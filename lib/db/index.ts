import type { PgliteDatabase } from "drizzle-orm/pglite";
import * as schema from "./schema";

/**
 * DB クライアント。
 *
 * - `process.env.DATABASE_URL` があれば Neon (drizzle-orm/neon-http) を使用。
 *   スキーマは `npx drizzle-kit push` で事前適用しておく前提。
 * - なければローカル PGlite (drizzle-orm/pglite) を `./.pglite` に永続化。
 *   初回アクセス時に ./drizzle のマイグレーションをプログラム的に適用する。
 *
 * どちらの場合も keywords テーブルが空なら初期キーワードを自動投入する。
 *
 * 使い方（他エージェント向け）:
 *   import { getDb } from "@/lib/db";
 *   import { speeches } from "@/lib/db/schema";
 *   const db = await getDb();
 *   const rows = await db.select().from(speeches);
 *
 * getDb() は初回のみスキーマ適用 + シードを行い、以降はシングルトンを返す。
 * Neon / PGlite いずれの実体でも、本アプリで使うクエリビルダの型は共通のため
 * 呼び出し側は AppDb として扱える。
 */
export type AppDb = PgliteDatabase<typeof schema>;

// HMR / 複数リクエスト間でシングルトンを共有する。
const globalForDb = globalThis as unknown as {
  __dbPromise?: Promise<AppDb>;
};

async function createDb(): Promise<AppDb> {
  const url = process.env.DATABASE_URL?.trim();

  if (url) {
    // --- Neon (本番) ---
    const { drizzle } = await import("drizzle-orm/neon-http");
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(url);
    const db = drizzle(sql, { schema });
    // Neon はスキーマ適用済み前提 (drizzle-kit push)。シードのみ実行。
    await seedIfEmpty(db);
    return db as unknown as AppDb;
  }

  // --- ローカル PGlite (開発) ---
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const path = await import("node:path");

  const dataDir = path.join(process.cwd(), ".pglite");
  const client = new PGlite(dataDir);
  const db = drizzle(client, { schema });

  // ./drizzle のマイグレーションを適用（冪等）。
  await migrate(db, {
    migrationsFolder: path.join(process.cwd(), "drizzle"),
  });

  await seedIfEmpty(db);
  return db;
}

/**
 * keywords が空なら初期キーワードを投入する。
 */
async function seedIfEmpty(db: unknown): Promise<void> {
  const { seedKeywords } = await import("../seed");
  await seedKeywords(db as never);
}

/**
 * 初期化済みの drizzle インスタンスを返す（シングルトン）。
 */
export async function getDb(): Promise<AppDb> {
  if (!globalForDb.__dbPromise) {
    globalForDb.__dbPromise = createDb().catch((err) => {
      // 失敗したら次回リトライできるようキャッシュを破棄。
      globalForDb.__dbPromise = undefined;
      throw err;
    });
  }
  return globalForDb.__dbPromise;
}

export { schema };
