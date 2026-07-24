import { keywords } from "./db/schema";

/**
 * 初期キーワード。label（表示名）と query（API 検索語）は同一で開始する。
 */
export const INITIAL_KEYWORDS: readonly string[] = [
  "サイバーセキュリティ",
  "サイバー攻撃",
  "AI",
  "人工知能",
  "生成AI",
  "情報保護",
  "個人情報",
  "クラウド",
  "量子",
  "半導体",
];

/**
 * keywords テーブルが空なら初期キーワードを投入する（冪等）。
 * drizzle の Neon / PGlite どちらのインスタンスでも動くよう緩く型付けする。
 */
export async function seedKeywords(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any,
): Promise<number> {
  const existing = await db.select({ id: keywords.id }).from(keywords).limit(1);
  if (existing.length > 0) {
    return 0;
  }

  await db.insert(keywords).values(
    INITIAL_KEYWORDS.map((k) => ({
      label: k,
      query: k,
      enabled: true,
    })),
  );

  return INITIAL_KEYWORDS.length;
}
