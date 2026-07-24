import Link from "next/link";
import { asc, eq } from "drizzle-orm";

import { getDb } from "@/lib/db";
import { keywords as keywordsTable, type SpeakerCategory } from "@/lib/db/schema";
import {
  parseSearchParams,
  searchSpeeches,
  CATEGORY_LABELS,
  PAGE_SIZE,
  type SearchParams,
} from "@/lib/search";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SearchForm, type KeywordOption } from "@/components/search/search-form";
import { highlight, makeSnippet } from "@/components/search/highlight";
import { toQueryString } from "@/components/search/query";

// 検索は searchParams と DB に依存する動的ページ。
export const dynamic = "force-dynamic";

function categoryLabel(cat: string | null): string {
  if (cat && cat in CATEGORY_LABELS) {
    return CATEGORY_LABELS[cat as SpeakerCategory];
  }
  return cat ?? "その他";
}

/** 表示用の「YYYY年M月D日」。パースできなければ元文字列。 */
function formatDate(date: string | null): string {
  if (!date) return "日付不明";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return date;
  return `${m[1]}年${Number(m[2])}月${Number(m[3])}日`;
}

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const params = parseSearchParams(raw);

  const db = await getDb();
  const kwRows = await db
    .select({ id: keywordsTable.id, label: keywordsTable.label })
    .from(keywordsTable)
    .where(eq(keywordsTable.enabled, true))
    .orderBy(asc(keywordsTable.id));
  const keywordOptions: KeywordOption[] = kwRows;

  const { items, total } = await searchSpeeches(params);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(params.page, totalPages);
  const rangeStart = total === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(currentPage * PAGE_SIZE, total);

  // 現在の検索条件を保持したクエリ文字列（詳細ページの戻りリンク・Word 出力用）
  const currentQuery = toQueryString(params, { includePage: false });
  const exportHref = `/api/export/docx${currentQuery ? `?${currentQuery}` : ""}`;

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold">発言検索</h1>
        <p className="text-sm text-muted-foreground">
          政府要人によるデジタル政策関連の国会発言を検索します。
        </p>
      </div>

      <SearchForm initial={params} keywords={keywordOptions} />

      {/* 結果ヘッダ */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
        <p className="text-sm text-muted-foreground">
          {total > 0 ? (
            <>
              <span className="font-medium text-foreground">{total}</span> 件中{" "}
              {rangeStart}–{rangeEnd} 件を表示
            </>
          ) : (
            "該当する発言はありません"
          )}
        </p>
        <Button
          render={<a href={exportHref} />}
          nativeButton={false}
          variant="outline"
          size="sm"
          aria-disabled={total === 0}
        >
          Word出力（検索結果）
        </Button>
      </div>

      {/* 結果一覧 */}
      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center">
          <p className="text-sm text-muted-foreground">
            条件に一致する発言が見つかりませんでした。
            <br />
            キーワードや期間などの絞り込みを緩めてお試しください。
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((s) => {
            const detailQs = new URLSearchParams();
            if (params.q) detailQs.set("q", params.q);
            if (currentQuery) detailQs.set("back", currentQuery);
            const detailHref = `/speech/${encodeURIComponent(s.speechId)}${
              detailQs.toString() ? `?${detailQs.toString()}` : ""
            }`;
            const snippet = makeSnippet(s.speechText ?? "", params.q);
            return (
              <li
                key={s.speechId}
                className="rounded-xl bg-card p-4 ring-1 ring-foreground/10 transition-colors hover:ring-foreground/20"
              >
                <Link href={detailHref} className="block space-y-2">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                    <span>{formatDate(s.date)}</span>
                    {s.house && <span>{s.house}</span>}
                    <span>
                      {s.meetingName}
                      {s.issue ? `（${s.issue}）` : ""}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-foreground">
                      {s.speaker ?? "発言者不明"}
                    </span>
                    {s.speakerPosition && (
                      <span className="text-sm text-muted-foreground">
                        {s.speakerPosition}
                      </span>
                    )}
                    <Badge variant="secondary">
                      {categoryLabel(s.speakerCategory)}
                    </Badge>
                    {s.keywordLabels.map((label) => (
                      <Badge key={label} variant="outline">
                        {label}
                      </Badge>
                    ))}
                  </div>

                  <p className="text-sm leading-relaxed text-foreground/90">
                    {highlight(snippet, params.q)}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {/* ページネーション */}
      {totalPages > 1 && (
        <Pagination
          params={params}
          currentPage={currentPage}
          totalPages={totalPages}
        />
      )}
    </div>
  );
}

function Pagination({
  params,
  currentPage,
  totalPages,
}: {
  params: SearchParams;
  currentPage: number;
  totalPages: number;
}) {
  const href = (page: number) => {
    const qs = toQueryString(params, { page });
    return qs ? `/?${qs}` : "/";
  };

  // 現在ページ周辺 + 端のページ番号を表示する
  const pages: number[] = [];
  const window = 2;
  for (let p = 1; p <= totalPages; p++) {
    if (p === 1 || p === totalPages || Math.abs(p - currentPage) <= window) {
      pages.push(p);
    }
  }

  return (
    <nav
      className="flex flex-wrap items-center justify-center gap-1"
      aria-label="ページネーション"
    >
      {currentPage > 1 ? (
        <Button
          render={<Link href={href(currentPage - 1)} />}
          nativeButton={false}
          variant="outline"
          size="sm"
        >
          前へ
        </Button>
      ) : (
        <Button variant="outline" size="sm" disabled>
          前へ
        </Button>
      )}

      {pages.map((p, i) => {
        const prev = pages[i - 1];
        const gap = prev !== undefined && p - prev > 1;
        return (
          <span key={p} className="flex items-center gap-1">
            {gap && <span className="px-1 text-muted-foreground">…</span>}
            {p === currentPage ? (
              <Button size="sm" aria-current="page">
                {p}
              </Button>
            ) : (
              <Button
                render={<Link href={href(p)} />}
                nativeButton={false}
                variant="outline"
                size="sm"
              >
                {p}
              </Button>
            )}
          </span>
        );
      })}

      {currentPage < totalPages ? (
        <Button
          render={<Link href={href(currentPage + 1)} />}
          nativeButton={false}
          variant="outline"
          size="sm"
        >
          次へ
        </Button>
      ) : (
        <Button variant="outline" size="sm" disabled>
          次へ
        </Button>
      )}
    </nav>
  );
}
