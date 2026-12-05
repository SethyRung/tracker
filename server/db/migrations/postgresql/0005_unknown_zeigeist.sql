CREATE TABLE "food_pick_dishes" (
	"id" text PRIMARY KEY NOT NULL,
	"room_id" text NOT NULL,
	"name" text NOT NULL,
	"created_by_user_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "food_pick_spins" (
	"id" text PRIMARY KEY NOT NULL,
	"room_id" text NOT NULL,
	"date_key" text NOT NULL,
	"winning_dish_id" text,
	"winning_dish_name" text NOT NULL,
	"winning_index" integer NOT NULL,
	"dishes_snapshot" jsonb NOT NULL,
	"started_at" timestamp NOT NULL,
	"duration_ms" integer NOT NULL,
	"spun_by_user_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "food_pick_dishes" ADD CONSTRAINT "food_pick_dishes_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_pick_dishes" ADD CONSTRAINT "food_pick_dishes_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_pick_spins" ADD CONSTRAINT "food_pick_spins_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_pick_spins" ADD CONSTRAINT "food_pick_spins_spun_by_user_id_user_id_fk" FOREIGN KEY ("spun_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "food_pick_dishes_room_id_idx" ON "food_pick_dishes" USING btree ("room_id");--> statement-breakpoint
CREATE INDEX "food_pick_spins_room_date_idx" ON "food_pick_spins" USING btree ("room_id","date_key");