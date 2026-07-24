import { NextResponse } from "next/server";
import { Packer } from "docx";
import { parseSearchParams, searchSpeeches } from "@/lib/search";
import { buildSpeechesDocument, MAX_SPEECHES, todayYmd } from "@/lib/docx";

// docx 生成は件数次第で時間がかかりうるため上限を伸ばす。
export const maxDuration = 60;

/**
 * 検索結果を Word (.docx) でエクスポートする。
 * クエリ契約は検索ページと共通（lib/search.ts の parseSearchParams / searchSpeeches）。
 * page は無視し、全件（最大 MAX_SPEECHES 件）を収録する。
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const params = parseSearchParams(Object.fromEntries(url.searchParams));

  let result;
  try {
    result = await searchSpeeches(params, { paginate: false });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }

  if (result.total === 0) {
    return NextResponse.json({ error: "該当する発言が見つかりませんでした。" }, { status: 404 });
  }

  const items = result.items.slice(0, MAX_SPEECHES);
  const doc = buildSpeechesDocument(items, result.total, params);
  const buffer = await Packer.toBuffer(doc);

  const filename = `kokkai-speeches-${todayYmd(new Date())}.docx`;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
