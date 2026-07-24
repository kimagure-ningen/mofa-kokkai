/**
 * 答弁に対応する「質問側の発言」を国会 API から特定・取得するモジュール。
 *
 * DB (speeches) には総理・官房長官・外務大臣・外務省参考人の「答弁」だけが
 * 収録されている。詳細ページで、その答弁が返している質問者の発言
 * （質問者名・会派・全文）を表示するために、会議内の発言列を辿って質問を特定する。
 *
 * 特定結果（見つからなかった場合も含む）は question_speeches にキャッシュし、
 * 2 回目以降は API を叩かず DB から即座に返す。
 */

import { eq } from "drizzle-orm";

import { getDb } from "@/lib/db";
import { questionSpeeches, type Speech } from "@/lib/db/schema";
import { REQUEST_INTERVAL_MS, type KokkaiSpeechRecord } from "@/lib/kokkai";

const API_BASE = "https://kokkai.ndl.go.jp/api/speech";

/** 質問特定に使う探索ウィンドウのサイズ（1 回の取得件数）。 */
const WINDOW_SIZE = 15;
/** answerOrder からどれだけ手前を探索開始点にするか。 */
const LOOKBACK = 13;

/** 呼び出し側に返す質問発言の形。 */
export interface QuestionSpeech {
  speechId: string;
  speechOrder: number;
  speaker: string | null;
  speakerYomi: string | null;
  speakerGroup: string | null;
  speechText: string | null;
  speechUrl: string | null;
}

/** 国会 API の 1 ページ応答（必要な部分のみ）。 */
interface KokkaiApiResponse {
  speechRecord?: KokkaiSpeechRecord[];
  message?: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 答弁の speechId サフィックスから speechOrder を取り出す。
 * 例: "122114103X00120260511_237" → 237。parse できなければ null。
 */
export function parseSpeechOrder(speechId: string): number | null {
  const m = /_(\d+)$/.exec(speechId);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isInteger(n) && n >= 0 ? n : null;
}

/**
 * ある発言レコードが「質問者の発言」かどうかを判定する。
 *
 * ヒューリスティック（実データ検証済み）:
 * - speakerPosition が null/空（他の閣僚・政府参考人の答弁は除外）
 * - speech 本文の先頭が「○委員長」「○議長」「○会長」「○副議長」でない（進行役の発言を除外）
 * - speaker が「会議録情報」でない（order 0 の会議録メタ情報を除外）
 */
export function isQuestioner(rec: KokkaiSpeechRecord): boolean {
  const pos = (rec.speakerPosition ?? "").trim();
  if (pos !== "") return false;

  const speaker = (rec.speaker ?? "").trim();
  if (speaker === "" || speaker === "会議録情報") return false;

  const head = (rec.speech ?? "").trimStart();
  if (/^○?(委員長|議長|会長|副議長)/.test(head)) return false;

  return true;
}

/**
 * issueId の会議から [start, start+count) の発言レコードを取得する。
 */
async function fetchWindow(
  issueId: string,
  start: number,
  count: number,
): Promise<KokkaiSpeechRecord[]> {
  const q = new URLSearchParams({
    recordPacking: "json",
    issueID: issueId,
    startRecord: String(start),
    maximumRecords: String(count),
  });
  const res = await fetch(`${API_BASE}?${q.toString()}`, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(
      `Kokkai API HTTP ${res.status} ${res.statusText} for issueID=${issueId} startRecord=${start}`,
    );
  }
  const data = (await res.json()) as KokkaiApiResponse;
  if (data.message) {
    throw new Error(`Kokkai API error: ${data.message}`);
  }
  return data.speechRecord ?? [];
}

function toQuestionSpeech(rec: KokkaiSpeechRecord): QuestionSpeech {
  return {
    speechId: rec.speechID,
    speechOrder: parseSpeechOrder(rec.speechID) ?? -1,
    speaker: rec.speaker || null,
    speakerYomi: rec.speakerYomi || null,
    speakerGroup: rec.speakerGroup || null,
    speechText: rec.speech || null,
    speechUrl: rec.speechURL || null,
  };
}

/**
 * ウィンドウ内で answerOrder より手前の発言を降順に走査し、
 * 最初に見つかる質問者発言を返す。無ければ null。
 */
function findQuestionInWindow(
  records: KokkaiSpeechRecord[],
  answerOrder: number,
): KokkaiSpeechRecord | null {
  const candidates = records
    .map((rec) => ({ rec, order: parseSpeechOrder(rec.speechID) }))
    .filter(
      (x): x is { rec: KokkaiSpeechRecord; order: number } =>
        x.order != null && x.order < answerOrder,
    )
    .sort((a, b) => b.order - a.order); // 降順（answer に近い方から）

  for (const { rec } of candidates) {
    if (isQuestioner(rec)) return rec;
  }
  return null;
}

/**
 * 答弁に対応する質問を API から特定する（DB キャッシュは使わない純ロジック）。
 * 見つかれば QuestionSpeech、見つからなければ null。
 * API エラーは呼び出し側へ throw する。
 */
export async function findQuestionForAnswer(
  issueId: string,
  answerOrder: number,
): Promise<QuestionSpeech | null> {
  // 1 回目: answerOrder の手前 LOOKBACK 件を含むウィンドウ。
  const firstStart = Math.max(1, answerOrder - LOOKBACK);
  const firstWindow = await fetchWindow(issueId, firstStart, WINDOW_SIZE);
  const hit = findQuestionInWindow(firstWindow, answerOrder);
  if (hit) return toQuestionSpeech(hit);

  // 2 回目: さらに手前を 1 回だけ追加取得（計最大 2 リクエスト）。
  const secondStart = Math.max(1, firstStart - WINDOW_SIZE);
  if (secondStart < firstStart) {
    await sleep(REQUEST_INTERVAL_MS);
    const secondWindow = await fetchWindow(issueId, secondStart, WINDOW_SIZE);
    const hit2 = findQuestionInWindow(secondWindow, answerOrder);
    if (hit2) return toQuestionSpeech(hit2);
  }

  return null;
}

/**
 * 答弁に対応する質問を返す。DB キャッシュ優先、なければ API 取得してキャッシュ。
 *
 * - キャッシュに status='found' があればそれを返す
 * - キャッシュに status='not_found' があれば null
 * - キャッシュが無ければ API 取得 → 結果を upsert → 返す
 * - answer.speechId の order が parse 不能 / issueId 欠落は not_found としてキャッシュ
 * - API エラー時はキャッシュせず null（次回再試行できるように）
 */
export async function getOrFetchQuestion(
  answer: Speech,
): Promise<QuestionSpeech | null> {
  const db = await getDb();

  // 1. キャッシュ確認。
  const cached = await db
    .select()
    .from(questionSpeeches)
    .where(eq(questionSpeeches.answerSpeechId, answer.speechId))
    .limit(1);

  const row = cached[0];
  if (row) {
    if (row.status !== "found") return null;
    return {
      speechId: row.questionSpeechId ?? "",
      speechOrder: row.speechOrder ?? -1,
      speaker: row.speaker,
      speakerYomi: row.speakerYomi,
      speakerGroup: row.speakerGroup,
      speechText: row.speechText,
      speechUrl: row.speechUrl,
    };
  }

  // 2. 特定に必要な情報を取り出す。
  const answerOrder = parseSpeechOrder(answer.speechId);
  const issueId = answer.issueId?.trim();

  if (answerOrder == null || !issueId) {
    // 構造的に特定不能 → not_found をキャッシュ。
    await cacheNotFound(db, answer.speechId);
    return null;
  }

  // 3. API 取得。
  let found: QuestionSpeech | null;
  try {
    found = await findQuestionForAnswer(issueId, answerOrder);
  } catch {
    // API エラーはキャッシュせず null（次回再試行）。
    return null;
  }

  // 4. 結果を upsert。
  if (found) {
    await db
      .insert(questionSpeeches)
      .values({
        answerSpeechId: answer.speechId,
        status: "found",
        questionSpeechId: found.speechId,
        speechOrder: found.speechOrder,
        speaker: found.speaker,
        speakerYomi: found.speakerYomi,
        speakerGroup: found.speakerGroup,
        speechText: found.speechText,
        speechUrl: found.speechUrl,
      })
      .onConflictDoUpdate({
        target: questionSpeeches.answerSpeechId,
        set: {
          status: "found",
          questionSpeechId: found.speechId,
          speechOrder: found.speechOrder,
          speaker: found.speaker,
          speakerYomi: found.speakerYomi,
          speakerGroup: found.speakerGroup,
          speechText: found.speechText,
          speechUrl: found.speechUrl,
          fetchedAt: new Date(),
        },
      });
    return found;
  }

  await cacheNotFound(db, answer.speechId);
  return null;
}

async function cacheNotFound(
  db: Awaited<ReturnType<typeof getDb>>,
  answerSpeechId: string,
): Promise<void> {
  await db
    .insert(questionSpeeches)
    .values({ answerSpeechId, status: "not_found" })
    .onConflictDoUpdate({
      target: questionSpeeches.answerSpeechId,
      set: {
        status: "not_found",
        questionSpeechId: null,
        speechOrder: null,
        speaker: null,
        speakerYomi: null,
        speakerGroup: null,
        speechText: null,
        speechUrl: null,
        fetchedAt: new Date(),
      },
    });
}
