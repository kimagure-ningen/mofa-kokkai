"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addKeywordAction } from "./actions";
import { initialActionState } from "./action-state";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "追加・全期間同期中...（数十秒かかります）" : "追加して全期間同期"}
    </Button>
  );
}

/**
 * キーワード追加フォーム。label のみ必須、query 未入力なら label と同値になる。
 * 追加後、そのままサーバー側で全期間 (2020-04-01〜) 同期まで実行する。
 * 同期は時間がかかるため、送信中はボタンで pending 状態を明示する。
 */
export function AddKeywordForm() {
  const [state, formAction, isPending] = useActionState(
    addKeywordAction,
    initialActionState,
  );

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3">
      <div className="space-y-1.5">
        <Label htmlFor="new-keyword-label">ラベル</Label>
        <Input
          id="new-keyword-label"
          name="label"
          placeholder="例: 量子暗号"
          required
          disabled={isPending}
          className="w-48"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="new-keyword-query">検索語（任意・未入力ならラベルと同じ）</Label>
        <Input
          id="new-keyword-query"
          name="query"
          placeholder="例: 量子暗号"
          disabled={isPending}
          className="w-56"
        />
      </div>
      <SubmitButton />
      {state.message && (
        <p
          className={`w-full text-sm ${
            state.ok ? "text-muted-foreground" : "text-destructive"
          }`}
        >
          {state.message}
        </p>
      )}
    </form>
  );
}
