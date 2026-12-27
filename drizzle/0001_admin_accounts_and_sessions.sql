-- Incremental migration: dedicated credential-based admin accounts & server-side sessions
-- (No social login; admins are manually provisioned by the deployment system account)
CREATE TABLE IF NOT EXISTS "admin_accounts" (
  "id" serial PRIMARY KEY NOT NULL,
  "email" text NOT NULL,
  "display_name" text NOT NULL,
  "password_hash" text NOT NULL,
  "role" text DEFAULT 'manager' NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_by_id" integer,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL,
  CONSTRAINT "admin_accounts_email_unique" UNIQUE("email")
);

CREATE TABLE IF NOT EXISTS "admin_sessions" (
  "id" serial PRIMARY KEY NOT NULL,
  "account_id" integer NOT NULL,
  "token_hash" text NOT NULL,
  "expires_at" timestamp NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  CONSTRAINT "admin_sessions_token_hash_unique" UNIQUE("token_hash")
);

ALTER TABLE "admin_sessions"
  ADD CONSTRAINT "admin_sessions_account_id_admin_accounts_id_fk"
  FOREIGN KEY ("account_id") REFERENCES "public"."admin_accounts"("id")
  ON DELETE cascade ON UPDATE no action;
