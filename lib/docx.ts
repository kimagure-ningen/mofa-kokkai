import {
  Document,
  Paragraph,
  TextRun,
  ExternalHyperlink,
  HeadingLevel,
  AlignmentType,
  Packer,
  type IRunOptions,
} from "docx";
import { CATEGORY_LABELS, type SearchParams } from "@/lib/search";
import type { Speech } from "@/lib/db/schema";

/**
 * Word (.docx) 出力の書式定義。
 *
 * 注意: 現状は標準フォーマット（REQUIREMENTS.md 未確定事項）。
 * 利用者から見本ファイルを受領し次第、この定数群および
 * buildSpeechesDocument() の段落構成をここだけ差し替えれば済むように
 * 生成ロジックを本ファイルに集約している。
 */

// --- 書式定数 -------------------------------------------------------

/** 明朝系フォント。Windows の MS Mincho / macOS の Hiragino Mincho ProN を想定。 */
export const FONT_FAMILY = "MS Mincho";
/** Word がフォントを解決できない環境向けのフォールバック指定。 */
export const FONT_FALLBACK = "Hiragino Mincho ProN";

/** 本文フォントサイズ（docx は half-point 単位。10.5pt = 21）。 */
export const FONT_SIZE_BODY = 21; // 10.5pt
/** 表紙タイトル。 */
export const FONT_SIZE_TITLE = 32; // 16pt
/** サマリ・出力日など表紙の補足行。 */
export const FONT_SIZE_SUBTITLE = 22; // 11pt
/** 発言見出し（日付・院・委員会）。 */
export const FONT_SIZE_HEADING = 26; // 13pt
/** メタ行（発言者・カテゴリ・キーワード）。 */
export const FONT_SIZE_META = 20; // 10pt
/** 出典表記など末尾の小さい注記。 */
export const FONT_SIZE_FOOTNOTE = 18; // 9pt

/** 収録件数の上限。超過分は切り詰め、その旨を文書内に明記する。 */
export const MAX_SPEECHES = 500;

const DOC_TITLE = "国会デジタル政策発言集";
const SOURCE_NOTICE = "出典: 国会会議録検索システム（https://kokkai.ndl.go.jp/）";

// --- ヘルパー --------------------------------------------------------

/**
 * docx の RunOptions 共通フォント指定。
 * ascii/eastAsia の両方に明朝フォントを指定し、Windows(MS Mincho) /
 * macOS(Hiragino Mincho ProN) のどちらでも和文が明朝で表示されるようにする。
 * eastAsia が解決できない環境では ascii → FONT_FALLBACK の順で処理系がフォールバックする。
 */
function runFont(size: number, extra: Partial<IRunOptions> = {}): IRunOptions {
  return {
    font: { ascii: FONT_FAMILY, eastAsia: FONT_FAMILY, hAnsi: FONT_FALLBACK },
    size,
    ...extra,
  };
}

function formatDateJa(dateStr: string | null): string {
  if (!dateStr) return "日付不明";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!m) return dateStr;
  const [, y, mo, d] = m;
  return `${y}年${Number(mo)}月${Number(d)}日`;
}

function todayYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}${m}${day}`;
}

function todayJa(d: Date): string {
  const y = d.getFullYear();
  const m = d.getMonth() + 1;
  const day = d.getDate();
  return `${y}年${m}月${day}日`;
}

/** 検索条件を「指定された条件のみ」列挙したサマリ文字列の配列を作る。 */
function buildConditionLines(params: SearchParams): string[] {
  const lines: string[] = [];
  if (params.q) lines.push(`自由語: ${params.q}`);
  if (params.categories.length > 0) {
    lines.push(`発言者カテゴリ: ${params.categories.map((c) => CATEGORY_LABELS[c]).join("、")}`);
  }
  if (params.from || params.until) {
    const from = params.from ?? "指定なし";
    const until = params.until ?? "指定なし";
    lines.push(`期間: ${from} 〜 ${until}`);
  }
  if (params.house) lines.push(`院: ${params.house}`);
  if (params.meeting) lines.push(`会議名: ${params.meeting}`);
  if (params.keywordIds.length > 0) {
    lines.push(`収集キーワードID: ${params.keywordIds.join("、")}`);
  }
  return lines;
}

function buildHeadingText(s: Speech): string {
  const parts = [formatDateJa(s.date)];
  const houseAndMeeting = [s.house, s.meetingName].filter(Boolean).join(" ");
  if (houseAndMeeting) parts.push(houseAndMeeting);
  // speeches.issue は国会APIの号数表記（例: "第1号"）をそのまま保持しているため、
  // そのまま連結する（「第」「号」を二重に付けない）。
  if (s.issue) parts.push(s.issue);
  return parts.join("　"); // 全角スペース区切り
}

function buildMetaText(s: Speech & { keywordLabels: string[] }): string {
  const speakerPart = s.speaker
    ? `${s.speaker}${s.speakerPosition ? `（${s.speakerPosition}）` : ""}`
    : "発言者不明";
  const categoryLabel =
    s.speakerCategory && s.speakerCategory in CATEGORY_LABELS
      ? CATEGORY_LABELS[s.speakerCategory as keyof typeof CATEGORY_LABELS]
      : s.speakerCategory ?? "";
  const bits = [speakerPart];
  if (categoryLabel) bits.push(`カテゴリ: ${categoryLabel}`);
  bits.push(`ヒットキーワード: ${s.keywordLabels.length > 0 ? s.keywordLabels.join("、") : "なし"}`);
  return bits.join("　／　");
}

/** 発言全文を \r\n（および \n）で段落分割する。全角スペースの字下げはそのまま残す。 */
function buildBodyParagraphs(text: string | null): Paragraph[] {
  if (!text) {
    return [
      new Paragraph({
        children: [new TextRun(runFont(FONT_SIZE_BODY, { text: "（本文なし）" }))],
      }),
    ];
  }
  const lines = text.split(/\r\n|\r|\n/);
  return lines.map(
    (line) =>
      new Paragraph({
        spacing: { after: 40 },
        children: [new TextRun(runFont(FONT_SIZE_BODY, { text: line }))],
      }),
  );
}

// --- メイン生成関数 ----------------------------------------------------

export type SpeechWithKeywords = Speech & { keywordLabels: string[] };

/**
 * 検索結果一式から .docx の Document オブジェクトを構築する。
 * 呼び出し側で Packer.toBuffer(doc) してレスポンスに載せる。
 *
 * @param items 収録対象の発言一覧（日付降順のまま渡すこと。ここでは並び替えない）
 * @param total フィルタ適用前の全件数（500件超の場合の案内に使用）
 * @param params 検索条件（サマリ表示用）
 * @param now 出力日時（テスト容易化のため注入可能。省略時は現在時刻）
 */
export function buildSpeechesDocument(
  items: SpeechWithKeywords[],
  total: number,
  params: SearchParams,
  now: Date = new Date(),
): Document {
  const truncated = total > MAX_SPEECHES;
  const children: Paragraph[] = [];

  // --- 表紙相当 ---
  children.push(
    new Paragraph({
      heading: HeadingLevel.TITLE,
      alignment: AlignmentType.CENTER,
      spacing: { after: 240 },
      children: [new TextRun(runFont(FONT_SIZE_TITLE, { text: DOC_TITLE, bold: true }))],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
      children: [new TextRun(runFont(FONT_SIZE_SUBTITLE, { text: `出力日: ${todayJa(now)}` }))],
    }),
  );

  const conditionLines = buildConditionLines(params);
  if (conditionLines.length > 0) {
    children.push(
      new Paragraph({
        spacing: { after: 60 },
        children: [new TextRun(runFont(FONT_SIZE_SUBTITLE, { text: "検索条件:", bold: true }))],
      }),
      ...conditionLines.map(
        (line) =>
          new Paragraph({
            spacing: { after: 40 },
            children: [new TextRun(runFont(FONT_SIZE_SUBTITLE, { text: `・${line}` }))],
          }),
      ),
    );
  } else {
    children.push(
      new Paragraph({
        spacing: { after: 60 },
        children: [new TextRun(runFont(FONT_SIZE_SUBTITLE, { text: "検索条件: 指定なし（全件）" }))],
      }),
    );
  }

  children.push(
    new Paragraph({
      spacing: { after: truncated ? 40 : 400 },
      children: [
        new TextRun(runFont(FONT_SIZE_SUBTITLE, { text: `総件数: ${total}件`, bold: true })),
      ],
    }),
  );

  if (truncated) {
    children.push(
      new Paragraph({
        spacing: { after: 400 },
        children: [
          new TextRun(
            runFont(FONT_SIZE_SUBTITLE, {
              text: `${total}件中${MAX_SPEECHES}件を収録。条件を絞ってください。`,
              bold: true,
              color: "C00000",
            }),
          ),
        ],
      }),
    );
  }

  // --- 各発言 ---
  for (const s of items) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 240, after: 80 },
        children: [new TextRun(runFont(FONT_SIZE_HEADING, { text: buildHeadingText(s), bold: true }))],
      }),
      new Paragraph({
        spacing: { after: 120 },
        children: [new TextRun(runFont(FONT_SIZE_META, { text: buildMetaText(s), italics: true }))],
      }),
      ...buildBodyParagraphs(s.speechText),
    );

    if (s.speechUrl) {
      children.push(
        new Paragraph({
          spacing: { after: 40 },
          children: [
            new TextRun(runFont(FONT_SIZE_META, { text: "原文: " })),
            new ExternalHyperlink({
              link: s.speechUrl,
              children: [
                new TextRun({
                  ...runFont(FONT_SIZE_META, { text: s.speechUrl }),
                  style: "Hyperlink",
                }),
              ],
            }),
          ],
        }),
      );
    }
  }

  // --- 出典表記 ---
  children.push(
    new Paragraph({
      spacing: { before: 400 },
      border: { top: { style: "single", size: 6, color: "999999" } },
      children: [new TextRun(runFont(FONT_SIZE_FOOTNOTE, { text: SOURCE_NOTICE }))],
    }),
  );

  return new Document({
    styles: {
      default: {
        document: {
          run: { font: FONT_FAMILY, size: FONT_SIZE_BODY },
        },
      },
    },
    sections: [
      {
        properties: {},
        children,
      },
    ],
  });
}

export async function speechesToDocxBuffer(
  items: SpeechWithKeywords[],
  total: number,
  params: SearchParams,
  now: Date = new Date(),
): Promise<Buffer> {
  const doc = buildSpeechesDocument(items, total, params, now);
  return Packer.toBuffer(doc);
}

export { todayYmd };
