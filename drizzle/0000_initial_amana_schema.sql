-- Initial Amana PostgreSQL schema (applied via Drizzle Kit / Cloud SQL UpdateSchema)
CREATE TABLE IF NOT EXISTS "campaign_updates" (
  "id" serial PRIMARY KEY NOT NULL,
  "campaign_id" integer NOT NULL,
  "title" text NOT NULL,
  "body" text NOT NULL,
  "amount_disbursed_usd_cents" integer DEFAULT 0 NOT NULL,
  "milestone_date" text NOT NULL,
  "author_email" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "campaigns" (
  "id" serial PRIMARY KEY NOT NULL,
  "slug" text NOT NULL,
  "title" text NOT NULL,
  "category" text NOT NULL,
  "location" text NOT NULL,
  "summary" text NOT NULL,
  "description" text NOT NULL,
  "image_url" text NOT NULL,
  "goal_usd_cents" integer NOT NULL,
  "raised_usd_cents" integer DEFAULT 0 NOT NULL,
  "donor_count" integer DEFAULT 0 NOT NULL,
  "impact_unit_label" text NOT NULL,
  "impact_unit_cost_usd_cents" integer NOT NULL,
  "status" text DEFAULT 'active' NOT NULL,
  "featured" boolean DEFAULT false NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL,
  CONSTRAINT "campaigns_slug_unique" UNIQUE("slug")
);

CREATE TABLE IF NOT EXISTS "donations" (
  "id" serial PRIMARY KEY NOT NULL,
  "campaign_id" integer NOT NULL,
  "donor_name" text NOT NULL,
  "donor_email" text NOT NULL,
  "donor_phone" text,
  "is_anonymous" boolean DEFAULT false NOT NULL,
  "note" text,
  "amount_original_cents" integer NOT NULL,
  "currency" text DEFAULT 'USD' NOT NULL,
  "exchange_rate_to_usd" text NOT NULL,
  "amount_usd_cents" integer NOT NULL,
  "gateway" text NOT NULL,
  "gateway_reference" text NOT NULL,
  "gateway_mode" text DEFAULT 'sandbox' NOT NULL,
  "frequency" text DEFAULT 'one_time' NOT NULL,
  "status" text DEFAULT 'completed' NOT NULL,
  "receipt_number" text NOT NULL,
  "tax_year" integer NOT NULL,
  "tax_deductible" boolean DEFAULT true NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  CONSTRAINT "donations_receipt_number_unique" UNIQUE("receipt_number")
);

CREATE TABLE IF NOT EXISTS "email_receipts" (
  "id" serial PRIMARY KEY NOT NULL,
  "donation_id" integer NOT NULL,
  "receipt_number" text NOT NULL,
  "recipient_email" text NOT NULL,
  "subject" text NOT NULL,
  "delivery_status" text NOT NULL,
  "tax_jurisdiction" text DEFAULT '501(c)(3) & PBO Eligible' NOT NULL,
  "sent_at" timestamp DEFAULT now() NOT NULL,
  CONSTRAINT "email_receipts_donation_id_unique" UNIQUE("donation_id"),
  CONSTRAINT "email_receipts_receipt_number_unique" UNIQUE("receipt_number")
);

CREATE TABLE IF NOT EXISTS "fund_allocations" (
  "id" serial PRIMARY KEY NOT NULL,
  "campaign_id" integer NOT NULL,
  "category" text NOT NULL,
  "description" text NOT NULL,
  "amount_usd_cents" integer NOT NULL,
  "vendor" text NOT NULL,
  "reference_code" text NOT NULL,
  "disbursed_at" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "recurring_subscriptions" (
  "id" serial PRIMARY KEY NOT NULL,
  "campaign_id" integer NOT NULL,
  "donor_name" text NOT NULL,
  "donor_email" text NOT NULL,
  "manage_token_hash" text NOT NULL,
  "amount_original_cents" integer NOT NULL,
  "currency" text DEFAULT 'USD' NOT NULL,
  "amount_usd_cents" integer NOT NULL,
  "gateway" text NOT NULL,
  "frequency" text NOT NULL,
  "status" text DEFAULT 'active' NOT NULL,
  "next_charge_date" timestamp NOT NULL,
  "total_contributed_usd_cents" integer DEFAULT 0 NOT NULL,
  "cycles_completed" integer DEFAULT 1 NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "users" (
  "id" serial PRIMARY KEY NOT NULL,
  "uid" text NOT NULL,
  "email" text NOT NULL,
  "display_name" text,
  "role" text DEFAULT 'viewer' NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL,
  CONSTRAINT "users_uid_unique" UNIQUE("uid"),
  CONSTRAINT "users_email_unique" UNIQUE("email")
);

ALTER TABLE "campaign_updates" ADD CONSTRAINT "campaign_updates_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "donations" ADD CONSTRAINT "donations_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "email_receipts" ADD CONSTRAINT "email_receipts_donation_id_donations_id_fk" FOREIGN KEY ("donation_id") REFERENCES "public"."donations"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "fund_allocations" ADD CONSTRAINT "fund_allocations_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "recurring_subscriptions" ADD CONSTRAINT "recurring_subscriptions_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;
