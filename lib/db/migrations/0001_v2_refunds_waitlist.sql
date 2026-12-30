CREATE TABLE "booking_refunds" (
	"order_id" uuid PRIMARY KEY NOT NULL,
	"payment_id" text NOT NULL,
	"submitted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "waitlist_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"match_id" integer NOT NULL,
	"section_id" integer NOT NULL,
	"status" text DEFAULT 'waiting' NOT NULL,
	"seat_id" integer,
	"offer_id" uuid,
	"expires_at" timestamp with time zone,
	"notified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "waitlist_entries_offer_id_unique" UNIQUE("offer_id"),
	CONSTRAINT "waitlist_status" CHECK ("waitlist_entries"."status" in ('waiting','offered','booked','expired','left'))
);
--> statement-breakpoint
ALTER TABLE "booking_refunds" ADD CONSTRAINT "booking_refunds_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waitlist_entries" ADD CONSTRAINT "waitlist_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waitlist_entries" ADD CONSTRAINT "waitlist_entries_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waitlist_entries" ADD CONSTRAINT "waitlist_entries_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waitlist_entries" ADD CONSTRAINT "waitlist_entries_seat_id_seats_id_fk" FOREIGN KEY ("seat_id") REFERENCES "public"."seats"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "one_active_waitlist_entry" ON "waitlist_entries" USING btree ("user_id","match_id","section_id") WHERE "waitlist_entries"."status" in ('waiting','offered');--> statement-breakpoint
CREATE UNIQUE INDEX "one_offer_per_seat" ON "waitlist_entries" USING btree ("match_id","seat_id") WHERE "waitlist_entries"."status" = 'offered';--> statement-breakpoint
CREATE INDEX "waitlist_next" ON "waitlist_entries" USING btree ("match_id","section_id","created_at") WHERE "waitlist_entries"."status" = 'waiting';