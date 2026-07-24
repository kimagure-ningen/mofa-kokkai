/**
 * サイト全体共通パスワード認証。
 *
 * - トークンは HMAC-SHA256(key = SITE_PASSWORD, message = 固定コンテキスト文字列) の hex 化。
 * - Web Crypto API (`crypto.subtle`) のみを使用するため、Node.js / Edge どちらの実行環境でも動く。
 * - proxy.ts（Edge/Node どちらのランタイムでも）と Server Action の双方から呼び出す想定。
 *
 * 注意: このファイルは DB など重い依存を import しないこと（proxy から毎リクエスト読み込まれるため）。
 */

/** Cookie に保存する認証トークンの名前。 */
export const AUTH_COOKIE_NAME = "site_auth";

/** トークン計算に使う固定コンテキスト文字列（アプリ・用途を変えたら値も変える）。 */
const AUTH_TOKEN_CONTEXT = "mofa-kokkai:site-auth:v1";

/** Cookie の有効期間（秒）。30日。 */
export const AUTH_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

function getSitePassword(): string | undefined {
  const v = process.env.SITE_PASSWORD;
  return v && v.length > 0 ? v : undefined;
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** 定数時間文字列比較（タイミング攻撃対策）。長さが違えば即 false。 */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * 現在の SITE_PASSWORD から期待されるセッショントークンを計算する。
 * SITE_PASSWORD が未設定の場合は null（＝誰も認証を通せない = フェイルクローズ）。
 */
export async function computeExpectedToken(): Promise<string | null> {
  const password = getSitePassword();
  if (!password) return null;
  return hmacSha256Hex(password, AUTH_TOKEN_CONTEXT);
}

/**
 * ログインフォームで入力されたパスワードが SITE_PASSWORD と一致するか検証する。
 */
export function verifySitePassword(input: string): boolean {
  const password = getSitePassword();
  if (!password) return false;
  return timingSafeEqual(input, password);
}

/**
 * Cookie から読んだトークンが正当かを検証する（proxy / server action 双方から使用）。
 */
export async function isValidAuthToken(
  token: string | undefined | null,
): Promise<boolean> {
  if (!token) return false;
  const expected = await computeExpectedToken();
  if (!expected) return false;
  return timingSafeEqual(token, expected);
}

/**
 * ログイン成功時に Cookie に設定するトークンを生成する。
 * （= computeExpectedToken と同じ値だが、呼び出し意図を明確にするための別名エクスポート）
 */
export async function generateAuthToken(): Promise<string | null> {
  return computeExpectedToken();
}
