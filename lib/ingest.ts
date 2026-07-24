import { eq } from "drizzle-orm";
import { getDb } from "./db";
import { keywords, speeches, speechKeywords, syncLogs } from "./db/schema";
import type { NewSpeech } from "./db/schema";
import {
  POSITION_QUERIES,
  REQUEST_INTERVAL_MS,
  classifySpeaker,
  fetchAll,
  type KokkaiSpeechRecord,
} from "./kokkai";

/** 収集開始の下限日（2020 年度以降）。 */
export const DEFAULT_START_DATE = "2020-04-01";

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Date -> YYYY-MM-DD */
function toDateString(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** lastSyncedAt の 14 日前を計算（差分取得の重複バッファ）。 */
function fromDateFor(lastSyncedAt: Date | null): string {
  if (!lastSyncedAt) return DEFAULT_START_DATE;
  const d = new Date(lastSyncedAt);
  d.setDate(d.getDate() - 14);
  const s = toDateString(d);
  // 下限を割り込まないようにする。
  return s < DEFAULT_START_DATE ? DEFAULT_START_DATE : s;
}

function toNewSpeech(r: KokkaiSpeechRecord): NewSpeech | null {
  const category = classifySpeaker(r.speakerPosition);
  if (!category) return null;
  return {
    speechId: r.speechID,
    issueId: r.issueID,
    session: typeof r.session === "number" ? r.session : Number(r.session) || null,
    house: r.nameOfHouse,
    meetingName: r.nameOfMeeting,
    issue: r.issue,
    date: r.date,
    speaker: r.speaker,
    speakerYomi: r.speakerYomi,
    speakerPosition: r.speakerPosition,
    speakerCategory: category,
    speechText: r.speech,
    speechUrl: r.speechURL,
    meetingUrl: r.meetingURL,
    aiSummary: null,
    aiTopics: null,
  };
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

export interface SyncResult {
  keywordId: number;
  fetched: number;
  classified: number;
  newCount: number;
  byCategory: Record<string, number>;
}

/**
 * 1 キーワードを収集する。
 * 4 役職クエリ × キーワードで全ページ取得 → 厳密分類 → upsert。
 *
 * @param keywordId 対象キーワード ID
 * @param fromDate  収集開始日 YYYY-MM-DD。省略時は lastSyncedAt の 14 日前（初回は 2020-04-01）。
 */
export async function syncKeyword(
  keywordId: number,
  fromDate?: string,
): Promise<SyncResult> {
  const db = await getDb();

  const kwRows = await db
    .select()
    .from(keywords)
    .where(eq(keywords.id, keywordId))
    .limit(1);
  const kw = kwRows[0];
  if (!kw) {
    throw new Error(`keyword id=${keywordId} not found`);
  }

  const from = fromDate ?? fromDateFor(kw.lastSyncedAt);

  // sync ログ開始
  const logRows = await db
    .insert(syncLogs)
    .values({ keywordId, status: "running" })
    .returning({ id: syncLogs.id });
  const logId = logRows[0].id;

  try {
    // 4 役職クエリを直列で全取得。
    const rawRecords: KokkaiSpeechRecord[] = [];
    for (let i = 0; i < POSITION_QUERIES.length; i++) {
      const pos = POSITION_QUERIES[i];
      const recs = await fetchAll({
        any: kw.query,
        speakerPosition: pos,
        from,
      });
      rawRecords.push(...recs);
      // クエリ間もマナーとして待つ（最後は不要）。
      if (i < POSITION_QUERIES.length - 1) await sleep(REQUEST_INTERVAL_MS);
    }

    // 厳密分類 + speechId で重複排除。
    const bySpeechId = new Map<string, NewSpeech>();
    for (const r of rawRecords) {
      const mapped = toNewSpeech(r);
      if (mapped) bySpeechId.set(mapped.speechId, mapped);
    }
    const rows = [...bySpeechId.values()];

    const byCategory: Record<string, number> = { pm: 0, cco: 0, fm: 0, mofa: 0 };
    for (const row of rows) {
      const c = row.speakerCategory ?? "";
      byCategory[c] = (byCategory[c] ?? 0) + 1;
    }

    // speeches を upsert（既存は保持 = タグ追加のみ）。新規挿入数を数える。
    let newCount = 0;
    for (const part of chunk(rows, 500)) {
      const inserted = await db
        .insert(speeches)
        .values(part)
        .onConflictDoNothing({ target: speeches.speechId })
        .returning({ id: speeches.speechId });
      newCount += inserted.length;
    }

    // speech_keywords のタグ付け（重複は無視）。
    const links = rows.map((r) => ({ speechId: r.speechId, keywordId }));
    for (const part of chunk(links, 500)) {
      await db.insert(speechKeywords).values(part).onConflictDoNothing();
    }

    // キーワードの最終同期時刻を更新。
    await db
      .update(keywords)
      .set({ lastSyncedAt: new Date() })
      .where(eq(keywords.id, keywordId));

    // ログ確定。
    await db
      .update(syncLogs)
      .set({ finishedAt: new Date(), newCount, status: "success" })
      .where(eq(syncLogs.id, logId));

    return {
      keywordId,
      fetched: rawRecords.length,
      classified: rows.length,
      newCount,
      byCategory,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await db
      .update(syncLogs)
      .set({ finishedAt: new Date(), status: "error", message })
      .where(eq(syncLogs.id, logId));
    throw err;
  }
}

/**
 * enabled な全キーワードを直列で収集する。
 */
export async function syncAll(fromDate?: string): Promise<SyncResult[]> {
  const db = await getDb();
  const enabledKeywords = await db
    .select({ id: keywords.id })
    .from(keywords)
    .where(eq(keywords.enabled, true));

  const results: SyncResult[] = [];
  for (const kw of enabledKeywords) {
    const res = await syncKeyword(kw.id, fromDate);
    results.push(res);
  }
  return results;
}
