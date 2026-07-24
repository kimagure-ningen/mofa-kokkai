CREATE TABLE "question_speeches" (
	"answer_speech_id" text PRIMARY KEY NOT NULL,
	"status" text NOT NULL,
	"question_speech_id" text,
	"speech_order" integer,
	"speaker" text,
	"speaker_yomi" text,
	"speaker_group" text,
	"speech_text" text,
	"speech_url" text,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "question_speeches" ADD CONSTRAINT "question_speeches_answer_speech_id_speeches_speech_id_fk" FOREIGN KEY ("answer_speech_id") REFERENCES "public"."speeches"("speech_id") ON DELETE cascade ON UPDATE no action;