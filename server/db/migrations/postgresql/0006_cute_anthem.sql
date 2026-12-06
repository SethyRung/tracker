ALTER TABLE "entries" ADD COLUMN "cleared_at" timestamp;--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "clear_undo_requested_at" timestamp;