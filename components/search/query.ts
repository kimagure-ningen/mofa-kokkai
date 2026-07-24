import type { SearchParams } from "@/lib/search-contract";

/**
 * SearchParams を URL クエリ文字列（lib/search の契約）に復元する。
 * page を渡すとそのページ番号を使う。1 の場合は page を省略する。
 * includePage=false で page を常に省略（Word 出力用: 全件対象）。
 */
export function toQueryString(
  params: SearchParams,
  opts: { page?: number; includePage?: boolean } = {},
): string {
  const { includePage = true } = opts;
  const sp = new URLSearchParams();
  if (params.q) sp.set("q", params.q);
  if (params.categories.length > 0) sp.set("category", params.categories.join(","));
  if (params.keywordIds.length > 0) sp.set("keyword", params.keywordIds.join(","));
  if (params.from) sp.set("from", params.from);
  if (params.until) sp.set("until", params.until);
  if (params.house) sp.set("house", params.house);
  if (params.meeting) sp.set("meeting", params.meeting);
  if (includePage) {
    const page = opts.page ?? params.page;
    if (page > 1) sp.set("page", String(page));
  }
  return sp.toString();
}
