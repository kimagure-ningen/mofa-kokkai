import type { SpeakerCategory } from "@/lib/db/schema";

/**
 * 検索条件の共通契約（DB 非依存の純粋部分）。
 * クライアントコンポーネントはこのファイルだけを import すること。
 * DB を使う検索本体 searchSpeeches は lib/search.ts にある
 * （lib/search.ts は本ファイルを再エクスポートするのでサーバー側は従来どおりで良い）。
 *
 * URL クエリパラメータ契約:
 *   q        自由語（発言本文・発言者名を部分一致）
 *   category pm|cco|fm|mofa をカンマ区切り
 *   keyword  keywords.id をカンマ区切り
 *   from     YYYY-MM-DD（発言日の下限）
 *   until    YYYY-MM-DD（発言日の上限）
 *   house    衆議院 | 参議院
 *   meeting  会議名の部分一致（例: 外務委員会）
 *   page     1始まりのページ番号（エクスポート時は無視して全件）
 */
export type SearchParams = {
  q?: string;
  categories: SpeakerCategory[];
  keywordIds: number[];
  from?: string;
  until?: string;
  house?: string;
  meeting?: string;
  page: number;
};

export const PAGE_SIZE = 20;

export const VALID_CATEGORIES: SpeakerCategory[] = ["pm", "cco", "fm", "mofa"];

export const CATEGORY_LABELS: Record<SpeakerCategory, string> = {
  pm: "内閣総理大臣",
  cco: "内閣官房長官",
  fm: "外務大臣",
  mofa: "外務省（政府参考人）",
};

type RawParams = Record<string, string | string[] | undefined>;

function first(v: string | string[] | undefined): string | undefined {
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.trim() !== "" ? s.trim() : undefined;
}

export function parseSearchParams(raw: RawParams): SearchParams {
  const categories = (first(raw.category)?.split(",") ?? [])
    .filter((c): c is SpeakerCategory => VALID_CATEGORIES.includes(c as SpeakerCategory));
  const keywordIds = (first(raw.keyword)?.split(",") ?? [])
    .map((s) => Number.parseInt(s, 10))
    .filter((n) => Number.isInteger(n) && n > 0);
  const date = (v: string | undefined) =>
    v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined;
  const page = Number.parseInt(first(raw.page) ?? "1", 10);
  return {
    q: first(raw.q),
    categories,
    keywordIds,
    from: date(first(raw.from)),
    until: date(first(raw.until)),
    house: first(raw.house),
    meeting: first(raw.meeting),
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}
