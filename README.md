This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## 国会デジタル政策発言DB

国会会議録から政府要人（総理・官房長官・外務大臣・外務省）のデジタル政策関連発言を収集・検索するシステム。要件は `REQUIREMENTS.md` を参照。

### 環境変数

`.env.local.example` を `.env.local` にコピーして設定する。

- `DATABASE_URL` — Neon Postgres 接続文字列。**空にすると開発用のローカル PGlite (`./.pglite`) を自動使用**する。
- `SITE_PASSWORD` — サイト共通パスワード（認証 middleware 用）。
- `CRON_SECRET` — Vercel Cron 検証トークン。空ならローカル扱いで許可。

### データベース

- **ローカル開発 (PGlite)**: `DATABASE_URL` を空にすると、初回アクセス時に `./drizzle` のマイグレーションが自動適用され、`keywords` が空なら初期キーワードが自動投入される。追加操作は不要。
- **本番 (Neon)**: `DATABASE_URL` を設定したうえで、スキーマを一度 push する:

  ```bash
  npm run db:push        # = npx drizzle-kit push
  ```

- スキーマ変更時のマイグレーション生成:

  ```bash
  npm run db:generate    # = npx drizzle-kit generate → ./drizzle
  ```

### 収集の実行

- 週次自動収集: Vercel Cron が `GET /api/cron/sync` を呼ぶ（`vercel.json` 参照）。
- 手動トリガー: `POST /api/sync`。body `{"keywordId": <id>}` で単一キーワードを全期間再同期、body なしで全キーワード差分同期。

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
