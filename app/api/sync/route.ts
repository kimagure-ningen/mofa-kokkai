import { NextResponse } from "next/server";
import { syncAll, syncKeyword, DEFAULT_START_DATE } from "@/lib/ingest";

// 収集は時間がかかるため実行時間上限を最大化。
export const maxDuration = 300;
export const dynamic = "force-dynamic";

/**
 * 手動同期トリガー（管理画面から呼ぶ想定）。
 * body: { keywordId?: number }
 *   - 指定あり: そのキーワードのみ全期間 (2020-04-01 から) 再同期
 *   - 指定なし: enabled 全キーワードを差分同期 (syncAll)
 */
export async function POST(request: Request) {
  let keywordId: number | undefined;
  try {
    const body = await request.json().catch(() => ({}));
    if (body && typeof body.keywordId === "number") {
      keywordId = body.keywordId;
    }
  } catch {
    // body なしは許容。
  }

  try {
    if (keywordId !== undefined) {
      const result = await syncKeyword(keywordId, DEFAULT_START_DATE);
      return NextResponse.json({ ok: true, result });
    }
    const results = await syncAll();
    const totalNew = results.reduce((s, r) => s + r.newCount, 0);
    return NextResponse.json({ ok: true, totalNew, results });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
