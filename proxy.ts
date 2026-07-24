import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { AUTH_COOKIE_NAME, isValidAuthToken } from "@/lib/auth";

/**
 * サイト全体を共通パスワードで保護する Proxy（Next.js 16 以降、旧 middleware）。
 *
 * - Cookie `site_auth` の値を `lib/auth.ts` と同じ HMAC 計算で検証する。
 * - 認証済みなら素通し。未認証時:
 *   - `/api/*` へのアクセスは 401 JSON を返す
 *   - それ以外（ページ）は /login にリダイレクトする（元のパスを `from` クエリに保持）
 *
 * matcher で以下を除外する:
 *   - /login（ログインページ自体。無限リダイレクト防止）
 *   - /api/cron/sync（Vercel Cron 専用。CRON_SECRET で別途保護済み）
 *   - /_next/static, /_next/image, favicon.ico、その他静的アセット拡張子
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  const authed = await isValidAuthToken(token);

  if (authed) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const loginUrl = new URL("/login", request.url);
  if (pathname !== "/") {
    loginUrl.searchParams.set("from", pathname);
  }
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|login|api/cron/sync|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|txt|xml)$).*)",
  ],
};
