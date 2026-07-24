import { and, count, desc, eq, gte, ilike, inArray, lte, or, type SQL } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { speeches, speechKeywords, keywords, type Speech } from "@/lib/db/schema";
import type { SearchParams } from "./search-contract";
import { PAGE_SIZE } from "./search-contract";

/**
 * 検索本体（DB 依存）。検索ページ・Word出力 API の両方がこのファイルの
 * searchSpeeches を使うことで、画面の検索結果とエクスポート内容が必ず一致する。
 *
 * 型・定数・URL クエリのパース（DB 非依存の契約部分）は lib/search-contract.ts
 * にあり、ここから再エクスポートする。クライアントコンポーネントは
 * search-contract.ts を直接 import すること（DB がブラウザバンドルに入るため）。
 */
export {
  PAGE_SIZE,
  VALID_CATEGORIES,
  CATEGORY_LABELS,
  parseSearchParams,
  type SearchParams,
} from "./search-contract";

export type SearchResult = {
  items: (Speech & { keywordLabels: string[] })[];
  total: number;
};

/**
 * 検索本体。limit を省略するとページングなしで全件返す（Word出力用）。
 */
export async function searchSpeeches(
  params: SearchParams,
  opts: { paginate?: boolean } = { paginate: true },
): Promise<SearchResult> {
  const db = await getDb();

  const conds: SQL[] = [];
  if (params.q) {
    const pattern = `%${params.q}%`;
    conds.push(or(ilike(speeches.speechText, pattern), ilike(speeches.speaker, pattern))!);
  }
  if (params.categories.length > 0) {
    conds.push(inArray(speeches.speakerCategory, params.categories));
  }
  if (params.from) conds.push(gte(speeches.date, params.from));
  if (params.until) conds.push(lte(speeches.date, params.until));
  if (params.house) conds.push(eq(speeches.house, params.house));
  if (params.meeting) conds.push(ilike(speeches.meetingName, `%${params.meeting}%`));
  if (params.keywordIds.length > 0) {
    const sub = db
      .select({ speechId: speechKeywords.speechId })
      .from(speechKeywords)
      .where(inArray(speechKeywords.keywordId, params.keywordIds));
    conds.push(inArray(speeches.speechId, sub));
  }
  const where = conds.length > 0 ? and(...conds) : undefined;

  const [{ total }] = await db.select({ total: count() }).from(speeches).where(where);

  let query = db
    .select()
    .from(speeches)
    .where(where)
    .orderBy(desc(speeches.date), desc(speeches.speechId))
    .$dynamic();
  if (opts.paginate !== false) {
    query = query.limit(PAGE_SIZE).offset((params.page - 1) * PAGE_SIZE);
  }
  const rows = await query;

  // ヒットした発言に付いている収集キーワードのタグを一括取得
  const labelsBySpeech = new Map<string, string[]>();
  if (rows.length > 0) {
    const tagRows = await db
      .select({
        speechId: speechKeywords.speechId,
        label: keywords.label,
      })
      .from(speechKeywords)
      .innerJoin(keywords, eq(speechKeywords.keywordId, keywords.id))
      .where(inArray(speechKeywords.speechId, rows.map((r) => r.speechId)));
    for (const t of tagRows) {
      const list = labelsBySpeech.get(t.speechId) ?? [];
      list.push(t.label);
      labelsBySpeech.set(t.speechId, list);
    }
  }

  return {
    items: rows.map((r) => ({ ...r, keywordLabels: labelsBySpeech.get(r.speechId) ?? [] })),
    total,
  };
}
