import type { ReactNode } from "react";

/**
 * 正規表現用に検索語をエスケープする。
 */
function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * text 中の q に一致する部分を <mark> で囲んだ React ノード配列を返す。
 *
 * React が文字列を自動エスケープするため XSS 安全（dangerouslySetInnerHTML 不使用）。
 */
export function highlight(text: string, q?: string): ReactNode[] {
  const query = q?.trim();
  if (!query) return [text];

  const re = new RegExp(escapeRegExp(query), "gi");
  const nodes: ReactNode[] = [];
  let last = 0;
  let key = 0;
  let m: RegExpExecArray | null;

  while ((m = re.exec(text)) !== null) {
    if (m.index > last) nodes.push(text.slice(last, m.index));
    nodes.push(
      <mark
        key={key++}
        className="rounded-sm bg-yellow-200 px-0.5 text-foreground"
      >
        {m[0]}
      </mark>,
    );
    last = m.index + m[0].length;
    // ゼロ幅マッチによる無限ループを防ぐ
    if (m.index === re.lastIndex) re.lastIndex++;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

/**
 * 本文から検索語周辺を優先したスニペットを生成する。
 * q が本文に含まれればその周辺を、無ければ冒頭を最大 len 文字返す。
 */
export function makeSnippet(text: string, q?: string, len = 200): string {
  const clean = text.replace(/\r?\n/g, " ").replace(/\s+/g, " ").trim();
  const query = q?.trim();

  const head = () =>
    clean.length > len ? clean.slice(0, len).trimEnd() + "…" : clean;

  if (!query) return head();

  const idx = clean.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return head();

  const ctx = Math.max(0, Math.floor((len - query.length) / 3));
  const start = Math.max(0, idx - ctx);
  const end = Math.min(clean.length, start + len);
  let s = clean.slice(start, end).trim();
  if (start > 0) s = "…" + s;
  if (end < clean.length) s = s + "…";
  return s;
}
