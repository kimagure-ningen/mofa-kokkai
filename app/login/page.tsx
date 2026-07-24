import { LoginForm } from "./LoginForm";

/**
 * サイト全体共通パスワードのログインページ。
 * proxy.ts が未認証アクセスをここへリダイレクトする（?from=元のパス）。
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const { from } = await searchParams;

  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-6 py-16">
      <div className="space-y-2 text-center">
        <h1 className="text-2xl font-bold">ログイン</h1>
        <p className="text-sm text-muted-foreground">
          サイト共通パスワードを入力してください。
        </p>
      </div>
      <LoginForm from={from} />
    </div>
  );
}
