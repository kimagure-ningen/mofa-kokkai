"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { CATEGORY_LABELS, type SearchParams } from "@/lib/search-contract";
import type { SpeakerCategory } from "@/lib/db/schema";

export type KeywordOption = { id: number; label: string };

const CATEGORY_ORDER: SpeakerCategory[] = ["pm", "cco", "fm", "mofa"];
const HOUSE_OPTIONS = ["衆議院", "参議院"];

export function SearchForm({
  initial,
  keywords,
}: {
  initial: SearchParams;
  keywords: KeywordOption[];
}) {
  const router = useRouter();

  const [q, setQ] = useState(initial.q ?? "");
  const [categories, setCategories] = useState<SpeakerCategory[]>(
    initial.categories,
  );
  const [keywordIds, setKeywordIds] = useState<number[]>(initial.keywordIds);
  const [from, setFrom] = useState(initial.from ?? "");
  const [until, setUntil] = useState(initial.until ?? "");
  const [house, setHouse] = useState(initial.house ?? "");
  const [meeting, setMeeting] = useState(initial.meeting ?? "");

  function toggleCategory(cat: SpeakerCategory, checked: boolean) {
    setCategories((prev) =>
      checked ? [...prev, cat] : prev.filter((c) => c !== cat),
    );
  }

  function toggleKeyword(id: number, checked: boolean) {
    setKeywordIds((prev) =>
      checked ? [...prev, id] : prev.filter((k) => k !== id),
    );
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const sp = new URLSearchParams();
    if (q.trim()) sp.set("q", q.trim());
    if (categories.length > 0) sp.set("category", categories.join(","));
    if (keywordIds.length > 0) sp.set("keyword", keywordIds.join(","));
    if (from) sp.set("from", from);
    if (until) sp.set("until", until);
    if (house) sp.set("house", house);
    if (meeting.trim()) sp.set("meeting", meeting.trim());
    // 新しい検索は必ず 1 ページ目から
    const qs = sp.toString();
    router.push(qs ? `/?${qs}` : "/");
  }

  function handleReset() {
    setQ("");
    setCategories([]);
    setKeywordIds([]);
    setFrom("");
    setUntil("");
    setHouse("");
    setMeeting("");
    router.push("/");
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-5 rounded-xl bg-card p-4 ring-1 ring-foreground/10"
    >
      {/* 自由語 */}
      <div className="space-y-1.5">
        <Label htmlFor="q">自由語検索（発言本文・発言者名）</Label>
        <Input
          id="q"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="例: サイバー攻撃 経済安全保障"
        />
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {/* 発言者カテゴリ */}
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">発言者カテゴリ</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {CATEGORY_ORDER.map((cat) => (
              <Label key={cat} htmlFor={`cat-${cat}`} className="gap-2">
                <Checkbox
                  id={`cat-${cat}`}
                  checked={categories.includes(cat)}
                  onCheckedChange={(checked) => toggleCategory(cat, checked)}
                />
                <span className="font-normal">{CATEGORY_LABELS[cat]}</span>
              </Label>
            ))}
          </div>
        </fieldset>

        {/* 収集キーワード */}
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">収集キーワード</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {keywords.map((kw) => (
              <Label key={kw.id} htmlFor={`kw-${kw.id}`} className="gap-2">
                <Checkbox
                  id={`kw-${kw.id}`}
                  checked={keywordIds.includes(kw.id)}
                  onCheckedChange={(checked) => toggleKeyword(kw.id, checked)}
                />
                <span className="font-normal">{kw.label}</span>
              </Label>
            ))}
            {keywords.length === 0 && (
              <p className="text-sm text-muted-foreground">
                キーワード未登録
              </p>
            )}
          </div>
        </fieldset>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {/* 期間 */}
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">発言日（期間）</legend>
          <div className="flex items-center gap-2">
            <Input
              type="date"
              aria-label="開始日"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="w-auto"
            />
            <span className="text-muted-foreground">〜</span>
            <Input
              type="date"
              aria-label="終了日"
              value={until}
              onChange={(e) => setUntil(e.target.value)}
              className="w-auto"
            />
          </div>
        </fieldset>

        {/* 院 */}
        <div className="space-y-1.5">
          <Label htmlFor="house">院</Label>
          <select
            id="house"
            value={house}
            onChange={(e) => setHouse(e.target.value)}
            className="h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <option value="">指定なし</option>
            {HOUSE_OPTIONS.map((h) => (
              <option key={h} value={h}>
                {h}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 会議名 */}
      <div className="space-y-1.5">
        <Label htmlFor="meeting">会議名（部分一致）</Label>
        <Input
          id="meeting"
          value={meeting}
          onChange={(e) => setMeeting(e.target.value)}
          placeholder="例: 外務委員会"
        />
      </div>

      <div className="flex items-center gap-2">
        <Button type="submit">この条件で検索</Button>
        <Button type="button" variant="outline" onClick={handleReset}>
          条件をクリア
        </Button>
      </div>
    </form>
  );
}
