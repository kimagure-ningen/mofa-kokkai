import { NextResponse } from "next/server";
import { syncAll } from "@/lib/ingest";

// Vercel Function 実行時間上限（秒）。全キーワード直列収集のため最大化。
export const maxDuration = 300;
export const dynamic = "force-dynamic";

/**
 * 週次 Cron から呼ばれる差分同期エンドポイント。
 * Authorization: Bearer ${CRON_SECRET} を検証する。
 * CRON_SECRET 未設定ならローカル扱いで許可。
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (secret) {
    const auth = request.headers.get("authorization");
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
  }

  try {
    const results = await syncAll();
    const totalNew = results.reduce((s, r) => s + r.newCount, 0);
    return NextResponse.json({ ok: true, totalNew, results });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
