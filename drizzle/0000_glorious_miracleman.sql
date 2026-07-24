CREATE TABLE "keywords" (
	"id" serial PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"query" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"last_synced_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "speech_keywords" (
	"speech_id" text NOT NULL,
	"keyword_id" integer NOT NULL,
	CONSTRAINT "speech_keywords_speech_id_keyword_id_pk" PRIMARY KEY("speech_id","keyword_id")
);
--> statement-breakpoint
CREATE TABLE "speeches" (
	"speech_id" text PRIMARY KEY NOT NULL,
	"issue_id" text,
	"session" integer,
	"house" text,
	"meeting_name" text,
	"issue" text,
	"date" text,
	"speaker" text,
	"speaker_yomi" text,
	"speaker_position" text,
	"speaker_category" text,
	"speech_text" text,
	"speech_url" text,
	"meeting_url" text,
	"ai_summary" text,
	"ai_topics" text,
	"fetched_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sync_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"started_at" timestamp DEFAULT now() NOT NULL,
	"finished_at" timestamp,
	"keyword_id" integer,
	"new_count" integer DEFAULT 0 NOT NULL,
	"status" text NOT NULL,
	"message" text
);
--> statement-breakpoint
ALTER TABLE "speech_keywords" ADD CONSTRAINT "speech_keywords_speech_id_speeches_speech_id_fk" FOREIGN KEY ("speech_id") REFERENCES "public"."speeches"("speech_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "speech_keywords" ADD CONSTRAINT "speech_keywords_keyword_id_keywords_id_fk" FOREIGN KEY ("keyword_id") REFERENCES "public"."keywords"("id") ON DELETE cascade ON UPDATE no action;