CREATE TYPE "public"."mail_kind" AS ENUM('receipt', 'promotion');--> statement-breakpoint
CREATE TABLE "mail_outbox" (
	"registration_id" bigint NOT NULL,
	"kind" "mail_kind" NOT NULL,
	"initial_position" integer,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone DEFAULT now(),
	CONSTRAINT "mail_outbox_registration_id_kind_pk" PRIMARY KEY("registration_id","kind")
);
--> statement-breakpoint
ALTER TABLE "mail_outbox" ADD CONSTRAINT "mail_outbox_registration_id_registrations_id_fk" FOREIGN KEY ("registration_id") REFERENCES "public"."registrations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mail_due" ON "mail_outbox" USING btree ("next_attempt_at");