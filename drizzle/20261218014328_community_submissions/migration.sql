CREATE TABLE "place_submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"restaurant_id" integer,
	"place" jsonb,
	"photos" jsonb NOT NULL,
	"credit" jsonb NOT NULL,
	"email" text,
	"permission" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "submission_queue" ON "place_submissions" ("status","submitted_at");--> statement-breakpoint
CREATE INDEX "submission_place" ON "place_submissions" ("restaurant_id");--> statement-breakpoint
ALTER TABLE "place_submissions" ADD CONSTRAINT "place_submissions_restaurant_id_restaurants_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id");