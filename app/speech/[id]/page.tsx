import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";

import { getDb } from "@/lib/db";
import {
  speeches,
  speechKeywords,
  keywords as keywordsTable,
  type SpeakerCategory,
} from "@/lib/db/schema";
import { CATEGORY_LABELS } from "@/lib/search";
import { getOrFetchQuestion } from "@/lib/question";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { highlight } from "@/components/search/highlight";

export const dynamic = "force-dynamic";

function categoryLabel(cat: string | null): string {
  if (cat && cat in CATEGORY_LABELS) {
    return CATEGORY_LABELS[cat as SpeakerCategory];
  }
  return cat ?? "その他";
}

function formatDate(date: string | null): string {
  if (!date) return "日付不明";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return date;
  return `${m[1]}年${Number(m[2])}月${Number(m[3])}日`;
}

export default async function SpeechDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : undefined;
  const back = typeof sp.back === "string" ? sp.back : undefined;
  const backHref = back ? `/?${back}` : "/";

  const db = await getDb();
  const rows = await db
    .select()
    .from(speeches)
    .where(eq(speeches.speechId, id))
    .limit(1);
  const speech = rows[0];
  if (!speech) notFound();

  const tagRows = await db
    .select({ label: keywordsTable.label })
    .from(speechKeywords)
    .innerJoin(keywordsTable, eq(speechKeywords.keywordId, keywordsTable.id))
    .where(eq(speechKeywords.speechId, id));
  const keywordLabels = tagRows.map((t) => t.label);

  const paragraphs = (speech.speechText ?? "").split(/\r?\n/);

  // この答弁に対応する質問側の発言を取得（初回は API 取得、以降は DB キャッシュ）。
  const question = await getOrFetchQuestion(speech);
  const questionParagraphs = (question?.speechText ?? "").split(/\r?\n/);

  return (
    <article className="space-y-6">
      <div>
        <Link
          href={backHref}
          className="text-sm text-muted-foreground hover:underline"
        >
          ← 検索結果に戻る
        </Link>
      </div>

      {/* メタ情報 */}
      <header className="space-y-3 border-b pb-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <span>{formatDate(speech.date)}</span>
          {speech.house && <span>{speech.house}</span>}
          <span>
            {speech.meetingName}
            {speech.issue ? `（${speech.issue}）` : ""}
          </span>
          {speech.session != null && <span>第{speech.session}回国会</span>}
        </div>

        <h1 className="text-2xl font-bold">
          {speech.speaker ?? "発言者不明"}
          {speech.speakerPosition && (
            <span className="ml-2 align-middle text-base font-normal text-muted-foreground">
              {speech.speakerPosition}
            </span>
          )}
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">
            {categoryLabel(speech.speakerCategory)}
          </Badge>
          {keywordLabels.map((label) => (
            <Badge key={label} variant="outline">
              {label}
            </Badge>
          ))}
        </div>
      </header>

      {/* この答弁への質問 */}
      {question ? (
        <section className="space-y-3 rounded-lg border bg-muted/50 p-5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="text-sm font-semibold text-muted-foreground">
              この答弁への質問
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-base font-bold">
              {question.speaker ?? "質問者不明"}
            </span>
            {question.speakerGroup && (
              <Badge variant="outline">{question.speakerGroup}</Badge>
            )}
          </div>
          <div className="space-y-3 text-[0.95rem] leading-relaxed">
            {questionParagraphs.map((para, i) =>
              para.trim() === "" ? null : (
                <p key={i}>{highlight(para, q)}</p>
              ),
            )}
          </div>
          {question.speechUrl && (
            <div>
              <Button
                render={
                  <a
                    href={question.speechUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  />
                }
                nativeButton={false}
                variant="outline"
                size="sm"
              >
                質問の原文を見る
              </Button>
            </div>
          )}
        </section>
      ) : (
        <p className="text-sm text-muted-foreground">
          対応する質問を特定できませんでした
        </p>
      )}

      {/* 発言全文 */}
      <div className="space-y-4 text-[0.95rem] leading-relaxed">
        <h2 className="text-sm font-semibold text-muted-foreground">答弁</h2>
        {paragraphs.map((para, i) =>
          para.trim() === "" ? null : (
            <p key={i}>{highlight(para, q)}</p>
          ),
        )}
      </div>

      {/* 外部リンク */}
      <footer className="flex flex-wrap gap-2 border-t pt-5">
        {speech.speechUrl && (
          <Button
            render={
              <a
                href={speech.speechUrl}
                target="_blank"
                rel="noopener noreferrer"
              />
            }
            nativeButton={false}
            variant="outline"
            size="sm"
          >
            国会会議録で原文を見る
          </Button>
        )}
        {speech.meetingUrl && (
          <Button
            render={
              <a
                href={speech.meetingUrl}
                target="_blank"
                rel="noopener noreferrer"
              />
            }
            nativeButton={false}
            variant="outline"
            size="sm"
          >
            会議全体を見る
          </Button>
        )}
      </footer>
    </article>
  );
}
