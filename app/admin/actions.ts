"use server";

import { revalidatePath } from "next/cache";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { keywords, syncLogs } from "@/lib/db/schema";
import { DEFAULT_START_DATE, syncAll, syncKeyword } from "@/lib/ingest";

import type { ActionState } from "./action-state";

/**
 * 実行中 (status = 'running') の同期ジョブが既にあるかを調べる。
 * 二重実行防止のための簡易チェック（完全な排他制御ではないが、この管理画面の用途には十分）。
 */
async function hasRunningSync(): Promise<boolean> {
  const db = await getDb();
  const rows = await db
    .select({ id: syncLogs.id })
    .from(syncLogs)
    .where(eq(syncLogs.status, "running"))
    .limit(1);
  return rows.length > 0;
}

const RUNNING_MESSAGE =
  "他のキーワードの同期が実行中です。完了してからもう一度お試しください。";

/**
 * キーワードを追加し、そのまま全期間 (2020-04-01〜) の同期を実行する。
 * 同期には数十秒〜かかるため、呼び出し側 (client component) は useFormStatus / useActionState で
 * pending 状態を表示すること。
 */
export async function addKeywordAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const label = String(formData.get("label") ?? "").trim();
  const queryRaw = String(formData.get("query") ?? "").trim();

  if (!label) {
    return { ok: false, message: "ラベルを入力してください。" };
  }
  const query = queryRaw || label;

  if (await hasRunningSync()) {
    return { ok: false, message: RUNNING_MESSAGE };
  }

  const db = await getDb();
  const inserted = await db
    .insert(keywords)
    .values({ label, query, enabled: true })
    .returning({ id: keywords.id });
  const id = inserted[0]?.id;
  if (id === undefined) {
    return { ok: false, message: "キーワードの追加に失敗しました。" };
  }

  revalidatePath("/admin");

  try {
    const result = await syncKeyword(id, DEFAULT_START_DATE);
    revalidatePath("/admin");
    return {
      ok: true,
      message: `キーワード「${label}」を追加し、全期間同期しました（新規 ${result.newCount} 件）。`,
    };
  } catch (err) {
    revalidatePath("/admin");
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      message: `キーワード「${label}」は追加されましたが、同期に失敗しました: ${message}`,
    };
  }
}

/**
 * キーワードの有効/無効を切り替える（フォーム送信のみ、確認不要）。
 */
export async function toggleKeywordAction(
  id: number,
  nextEnabled: boolean,
): Promise<void> {
  const db = await getDb();
  await db.update(keywords).set({ enabled: nextEnabled }).where(eq(keywords.id, id));
  revalidatePath("/admin");
}

/**
 * キーワードを削除する。speech_keywords は ON DELETE CASCADE で連動削除されるが、
 * speeches 本体は残る（他キーワードのタグが付いていればそのまま検索対象であり続ける）。
 */
export async function deleteKeywordAction(id: number): Promise<void> {
  const db = await getDb();
  await db.delete(keywords).where(eq(keywords.id, id));
  revalidatePath("/admin");
}

/**
 * 1 キーワードのみ全期間 (2020-04-01〜) 再同期する。
 */
export async function resyncKeywordAction(
  id: number,
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  if (await hasRunningSync()) {
    return { ok: false, message: RUNNING_MESSAGE };
  }

  try {
    const result = await syncKeyword(id, DEFAULT_START_DATE);
    revalidatePath("/admin");
    return { ok: true, message: `全期間再同期しました（新規 ${result.newCount} 件）。` };
  } catch (err) {
    revalidatePath("/admin");
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, message: `同期に失敗しました: ${message}` };
  }
}

/**
 * enabled な全キーワードを差分同期する。
 */
export async function syncAllAction(
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  if (await hasRunningSync()) {
    return { ok: false, message: RUNNING_MESSAGE };
  }

  try {
    const results = await syncAll();
    revalidatePath("/admin");
    const total = results.reduce((sum, r) => sum + r.newCount, 0);
    return {
      ok: true,
      message: `全キーワードを差分同期しました（新規 ${total} 件、対象 ${results.length} キーワード）。`,
    };
  } catch (err) {
    revalidatePath("/admin");
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, message: `同期に失敗しました: ${message}` };
  }
}

export interface KeywordRow {
  id: number;
  label: string;
  query: string;
  enabled: boolean;
  lastSyncedAt: Date | null;
}

export interface SyncLogRow {
  id: number;
  startedAt: Date;
  finishedAt: Date | null;
  keywordId: number | null;
  keywordLabel: string | null;
  newCount: number;
  status: string;
  message: string | null;
}

/** キーワード一覧（id 昇順）。 */
export async function getKeywordRows(): Promise<KeywordRow[]> {
  const db = await getDb();
  return db
    .select({
      id: keywords.id,
      label: keywords.label,
      query: keywords.query,
      enabled: keywords.enabled,
      lastSyncedAt: keywords.lastSyncedAt,
    })
    .from(keywords)
    .orderBy(keywords.id);
}

/** 同期履歴の直近20件（新しい順）。キーワード名を結合して返す。 */
export async function getRecentSyncLogs(): Promise<SyncLogRow[]> {
  const db = await getDb();
  const rows = await db
    .select({
      id: syncLogs.id,
      startedAt: syncLogs.startedAt,
      finishedAt: syncLogs.finishedAt,
      keywordId: syncLogs.keywordId,
      keywordLabel: keywords.label,
      newCount: syncLogs.newCount,
      status: syncLogs.status,
      message: syncLogs.message,
    })
    .from(syncLogs)
    .leftJoin(keywords, eq(syncLogs.keywordId, keywords.id))
    .orderBy(desc(syncLogs.startedAt))
    .limit(20);
  return rows;
}
