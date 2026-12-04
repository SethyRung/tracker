ALTER TABLE "entries" ADD COLUMN "split_equally" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "recurring_templates" ADD COLUMN "split_equally" boolean DEFAULT false NOT NULL;