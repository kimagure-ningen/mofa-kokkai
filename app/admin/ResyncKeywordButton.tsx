"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { resyncKeywordAction } from "./actions";
import { type ActionState, initialActionState } from "./action-state";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="outline" size="sm" disabled={pending}>
      {pending ? "同期中..." : "全期間再同期"}
    </Button>
  );
}

/** 1 キーワード分の「全期間再同期」ボタン。実行中は pending 表示、結果はボタン下に出す。 */
export function ResyncKeywordButton({ id }: { id: number }) {
  const boundAction = resyncKeywordAction.bind(null, id);
  const [state, formAction] = useActionState<ActionState, FormData>(
    boundAction,
    initialActionState,
  );

  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <SubmitButton />
      {state.message && (
        <p
          className={`max-w-48 text-right text-xs text-wrap ${
            state.ok ? "text-muted-foreground" : "text-destructive"
          }`}
        >
          {state.message}
        </p>
      )}
    </form>
  );
}
