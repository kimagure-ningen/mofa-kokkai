import {
  pgTable,
  text,
  integer,
  serial,
  boolean,
  timestamp,
  primaryKey,
} from "drizzle-orm/pg-core";

/**
 * speeches: 国会会議録 API から取得した発言レコード。
 * speechId は国会 API の発言ID（グローバルに一意）を主キーに使う。
 */
export const speeches = pgTable("speeches", {
  speechId: text("speech_id").primaryKey(),
  issueId: text("issue_id"),
  session: integer("session"),
  house: text("house"),
  meetingName: text("meeting_name"),
  issue: text("issue"),
  date: text("date"), // YYYY-MM-DD
  speaker: text("speaker"),
  speakerYomi: text("speaker_yomi"),
  speakerPosition: text("speaker_position"),
  // 厳密分類したカテゴリ: 'pm' | 'cco' | 'fm' | 'mofa'
  speakerCategory: text("speaker_category"),
  speechText: text("speech_text"),
  speechUrl: text("speech_url"),
  meetingUrl: text("meeting_url"),
  // 第2フェーズ (AI 要約・トピック) 用。今は null 固定。
  aiSummary: text("ai_summary"),
  aiTopics: text("ai_topics"),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * keywords: 収集対象キーワード。管理画面から追加・編集可能。
 */
export const keywords = pgTable("keywords", {
  id: serial("id").primaryKey(),
  label: text("label").notNull(),
  query: text("query").notNull(),
  enabled: boolean("enabled").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
});

/**
 * speechKeywords: 発言 ⇔ キーワードの多対多。
 * 同一発言が複数キーワードにヒットする場合の重複排除を担う。
 */
export const speechKeywords = pgTable(
  "speech_keywords",
  {
    speechId: text("speech_id")
      .notNull()
      .references(() => speeches.speechId, { onDelete: "cascade" }),
    keywordId: integer("keyword_id")
      .notNull()
      .references(() => keywords.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.speechId, t.keywordId] })],
);

/**
 * questionSpeeches: 答弁 ⇔ 対応する質問側発言のキャッシュ。
 *
 * DB には閣僚等の「答弁」だけが収録されているため、詳細ページで
 * その答弁が返している「質問者の発言」を国会 API から都度取得する。
 * 取得結果（見つからなかった場合も含む）をここにキャッシュして再取得を防ぐ。
 */
export const questionSpeeches = pgTable("question_speeches", {
  // 答弁側の speechId（speeches の主キー）を PK 兼 FK にする。
  answerSpeechId: text("answer_speech_id")
    .primaryKey()
    .references(() => speeches.speechId, { onDelete: "cascade" }),
  // 'found' | 'not_found'。not_found もキャッシュして再取得を防ぐ。
  status: text("status").notNull(),
  questionSpeechId: text("question_speech_id"),
  speechOrder: integer("speech_order"),
  speaker: text("speaker"),
  speakerYomi: text("speaker_yomi"),
  speakerGroup: text("speaker_group"),
  speechText: text("speech_text"),
  speechUrl: text("speech_url"),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * syncLogs: 収集ジョブの実行履歴。
 */
export const syncLogs = pgTable("sync_logs", {
  id: serial("id").primaryKey(),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  keywordId: integer("keyword_id"),
  newCount: integer("new_count").notNull().default(0),
  // 'running' | 'success' | 'error'
  status: text("status").notNull(),
  message: text("message"),
});

export type Speech = typeof speeches.$inferSelect;
export type NewSpeech = typeof speeches.$inferInsert;
export type Keyword = typeof keywords.$inferSelect;
export type NewKeyword = typeof keywords.$inferInsert;
export type SyncLog = typeof syncLogs.$inferSelect;
export type QuestionSpeechRow = typeof questionSpeeches.$inferSelect;
export type NewQuestionSpeechRow = typeof questionSpeeches.$inferInsert;

export type SpeakerCategory = "pm" | "cco" | "fm" | "mofa";
