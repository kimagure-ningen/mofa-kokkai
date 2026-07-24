/**
 * 国会会議録検索システム 検索用 API クライアント。
 * https://kokkai.ndl.go.jp/api.html
 *
 * 発言単位出力 (/api/speech) を使用。認証不要・無料。
 * リクエスト間は 1 秒以上空ける（レートリミット配慮）。
 */

const API_BASE = "https://kokkai.ndl.go.jp/api/speech";
const MAX_RECORDS = 100;
export const REQUEST_INTERVAL_MS = 1200;

/** API が返す 1 発言レコードの生の形。 */
export interface KokkaiSpeechRecord {
  speechID: string;
  issueID: string;
  session: number;
  nameOfHouse: string;
  nameOfMeeting: string;
  issue: string;
  date: string; // YYYY-MM-DD
  speaker: string;
  speakerYomi: string;
  speakerGroup: string;
  speakerPosition: string;
  speakerRole: string;
  speech: string;
  speechURL: string;
  meetingURL: string;
}

interface KokkaiApiResponse {
  numberOfRecords: number;
  numberOfReturn: number;
  startRecord: number;
  nextRecordPosition: number | null;
  speechRecord?: KokkaiSpeechRecord[];
  message?: string;
}

export interface FetchParams {
  /** 全文検索語（any パラメータ）。 */
  any: string;
  /** speakerPosition（部分一致）。 */
  speakerPosition?: string;
  /** 収集開始日 YYYY-MM-DD。 */
  from?: string;
  /** 収集終了日 YYYY-MM-DD。 */
  until?: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildUrl(params: FetchParams, startRecord: number): string {
  const q = new URLSearchParams({
    recordPacking: "json",
    maximumRecords: String(MAX_RECORDS),
    startRecord: String(startRecord),
    any: params.any,
  });
  if (params.speakerPosition) q.set("speakerPosition", params.speakerPosition);
  if (params.from) q.set("from", params.from);
  if (params.until) q.set("until", params.until);
  return `${API_BASE}?${q.toString()}`;
}

/**
 * 1 ページ分（最大 100 件）を取得する。
 */
export async function fetchPage(
  params: FetchParams,
  startRecord: number,
): Promise<KokkaiApiResponse> {
  const url = buildUrl(params, startRecord);
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    // キャッシュせず毎回取得。
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(
      `Kokkai API HTTP ${res.status} ${res.statusText} for startRecord=${startRecord}`,
    );
  }
  const data = (await res.json()) as KokkaiApiResponse;
  if (data.message) {
    // API はエラーメッセージを message で返すことがある。
    throw new Error(`Kokkai API error: ${data.message}`);
  }
  return data;
}

/**
 * nextRecordPosition が尽きるまで全ページを取得して返す。
 * リクエスト間は REQUEST_INTERVAL_MS 空ける。
 */
export async function fetchAll(params: FetchParams): Promise<KokkaiSpeechRecord[]> {
  const all: KokkaiSpeechRecord[] = [];
  let start = 1;

  // 無限ループ防止のセーフティ上限（100件 * 500 = 5万件）。
  for (let page = 0; page < 500; page++) {
    const res = await fetchPage(params, start);
    if (res.speechRecord?.length) {
      all.push(...res.speechRecord);
    }
    if (!res.nextRecordPosition) {
      break;
    }
    start = res.nextRecordPosition;
    await sleep(REQUEST_INTERVAL_MS);
  }

  return all;
}

export type SpeakerCategory = "pm" | "cco" | "fm" | "mofa";

/**
 * 収集に使う 4 つの役職クエリ。
 * API の speakerPosition は部分一致なので、まず広く取得してからローカルで厳密分類する。
 */
export const POSITION_QUERIES: readonly string[] = [
  "内閣総理大臣",
  "内閣官房長官",
  "外務大臣",
  "外務省",
];

/**
 * speakerPosition をローカルで厳密分類してカテゴリを付与する。
 * 部分一致 API の過剰ヒット（例: "外務大臣政務官"）を除外する。
 * どのカテゴリにも該当しなければ null。
 */
export function classifySpeaker(speakerPosition: string): SpeakerCategory | null {
  const pos = (speakerPosition ?? "").trim();
  if (pos === "内閣総理大臣") return "pm";
  if (pos === "内閣官房長官") return "cco";
  // 完全一致のみ。"外務大臣政務官" / "外務副大臣" 等は除外。
  if (pos === "外務大臣") return "fm";
  // 外務省所属の政府参考人・局長級（"外務省北米局長" 等）。
  if (pos.includes("外務省")) return "mofa";
  return null;
}
