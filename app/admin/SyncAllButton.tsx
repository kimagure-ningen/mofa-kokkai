"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { syncAllAction } from "./actions";
import { initialActionState } from "./action-state";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "全キーワード同期中...（数分かかる場合があります）" : "全キーワード差分同期"}
    </Button>
  );
}

/** 全 enabled キーワードの差分同期をまとめて実行するボタン。 */
export function SyncAllButton() {
  const [state, formAction] = useActionState(syncAllAction, initialActionState);

  return (
    <form action={formAction} className="flex flex-col items-start gap-2">
      <SubmitButton />
      {state.message && (
        <p className={`text-sm ${state.ok ? "text-muted-foreground" : "text-destructive"}`}>
          {state.message}
        </p>
      )}
    </form>
  );
}
