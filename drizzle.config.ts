import { defineConfig } from "drizzle-kit";

/**
 * drizzle-kit 設定。
 * - migrations 生成: `npx drizzle-kit generate` → ./drizzle に SQL 出力
 * - Neon への適用: `npx drizzle-kit push`（DATABASE_URL 必須）
 * ローカル PGlite は起動時にプログラム的に migrate 実行するため push 不要。
 */
export default defineConfig({
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgres://localhost:5432/placeholder",
  },
});
