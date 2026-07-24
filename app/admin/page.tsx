import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AddKeywordForm } from "./AddKeywordForm";
import { DeleteKeywordButton } from "./DeleteKeywordButton";
import { ResyncKeywordButton } from "./ResyncKeywordButton";
import { SyncAllButton } from "./SyncAllButton";
import { getKeywordRows, getRecentSyncLogs, toggleKeywordAction } from "./actions";

// キーワード追加・全期間再同期・全キーワード差分同期はいずれも Server Action として
// このページから直接実行される（1キーワード10秒前後、全体で数分かかりうる）。
// route.ts (/api/sync) と同様に実行時間上限を最大化しておく。
export const maxDuration = 300;
export const dynamic = "force-dynamic";

function formatDateTime(d: Date | null): string {
  if (!d) return "—";
  return new Date(d).toLocaleString("ja-JP", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function StatusBadge({ status }: { status: string }) {
  if (status === "running") return <Badge variant="secondary">実行中</Badge>;
  if (status === "success") return <Badge variant="default">成功</Badge>;
  if (status === "error") return <Badge variant="destructive">エラー</Badge>;
  return <Badge variant="outline">{status}</Badge>;
}

/**
 * 管理画面: キーワード管理・手動同期トリガー・同期履歴。
 * DB アクセスは server component (このファイル) と server actions (./actions.ts) 側で行う。
 */
export default async function AdminPage() {
  const [keywordRows, syncLogRows] = await Promise.all([
    getKeywordRows(),
    getRecentSyncLogs(),
  ]);

  return (
    <div className="space-y-10">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold">管理</h1>
        <p className="text-muted-foreground">
          キーワードの追加・有効切替・削除、手動同期トリガー、同期履歴の確認ができます。
        </p>
      </div>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">キーワード追加</h2>
        <p className="text-sm text-muted-foreground">
          ラベルのみ入力すると検索語も同じ値になります。追加すると自動的に2020年4月以降の全期間で収集します。
        </p>
        <AddKeywordForm />
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-lg font-semibold">
            キーワード一覧（{keywordRows.length}件）
          </h2>
          <SyncAllButton />
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>ラベル</TableHead>
              <TableHead>検索語</TableHead>
              <TableHead>状態</TableHead>
              <TableHead>最終同期</TableHead>
              <TableHead className="text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {keywordRows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="text-center whitespace-normal text-muted-foreground"
                >
                  キーワードがありません
                </TableCell>
              </TableRow>
            )}
            {keywordRows.map((kw) => {
              const toggleAction = toggleKeywordAction.bind(null, kw.id, !kw.enabled);
              return (
                <TableRow key={kw.id}>
                  <TableCell className="font-medium">{kw.label}</TableCell>
                  <TableCell className="text-muted-foreground">{kw.query}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Badge variant={kw.enabled ? "default" : "outline"}>
                        {kw.enabled ? "有効" : "無効"}
                      </Badge>
                      <form action={toggleAction}>
                        <Button type="submit" variant="ghost" size="sm">
                          {kw.enabled ? "無効にする" : "有効にする"}
                        </Button>
                      </form>
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDateTime(kw.lastSyncedAt)}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-2">
                      <ResyncKeywordButton id={kw.id} />
                      <DeleteKeywordButton id={kw.id} label={kw.label} />
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">同期履歴（直近20件）</h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>開始</TableHead>
              <TableHead>終了</TableHead>
              <TableHead>キーワード</TableHead>
              <TableHead>新規件数</TableHead>
              <TableHead>状態</TableHead>
              <TableHead>メッセージ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {syncLogRows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="text-center whitespace-normal text-muted-foreground"
                >
                  同期履歴がありません
                </TableCell>
              </TableRow>
            )}
            {syncLogRows.map((log) => (
              <TableRow key={log.id}>
                <TableCell className="text-muted-foreground">
                  {formatDateTime(log.startedAt)}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {formatDateTime(log.finishedAt)}
                </TableCell>
                <TableCell>
                  {log.keywordLabel ?? (log.keywordId ? `#${log.keywordId}` : "—")}
                </TableCell>
                <TableCell>{log.newCount}</TableCell>
                <TableCell>
                  <StatusBadge status={log.status} />
                </TableCell>
                <TableCell
                  className="max-w-72 truncate text-muted-foreground"
                  title={log.message ?? undefined}
                >
                  {log.message ?? ""}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
