"use client";

import { Button } from "@/components/ui/button";
import { deleteKeywordAction } from "./actions";

/** 確認ダイアログ付きの削除ボタン。発言本体は残り、タグ付けのみ解除される旨を伝える。 */
export function DeleteKeywordButton({ id, label }: { id: number; label: string }) {
  const boundAction = deleteKeywordAction.bind(null, id);

  return (
    <form
      action={boundAction}
      onSubmit={(e) => {
        const confirmed = window.confirm(
          `キーワード「${label}」を削除しますか？\n収集済みの発言データ自体は削除されません（このキーワードのタグ付けのみ解除されます）。`,
        );
        if (!confirmed) {
          e.preventDefault();
        }
      }}
    >
      <Button type="submit" variant="destructive" size="sm">
        削除
      </Button>
    </form>
  );
}
