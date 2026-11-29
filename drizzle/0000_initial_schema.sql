CREATE TYPE "public"."import_status" AS ENUM('validated', 'has_errors', 'committed', 'discarded');--> statement-breakpoint
CREATE TYPE "public"."medicine_status" AS ENUM('draft', 'published', 'archived');--> statement-breakpoint
CREATE TYPE "public"."quotation_status" AS ENUM('draft', 'sent', 'accepted', 'rejected', 'expired', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."quote_request_status" AS ENUM('submitted', 'under_review', 'converted', 'closed');--> statement-breakpoint
CREATE TYPE "public"."staff_role" AS ENUM('super_admin', 'sales', 'catalogue_manager');--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" uuid,
	"action" varchar(100) NOT NULL,
	"entity_type" varchar(80) NOT NULL,
	"entity_id" uuid,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"ip_hash" varchar(64),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "business_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"singleton" boolean DEFAULT true NOT NULL,
	"legal_name" varchar(220) NOT NULL,
	"display_name" varchar(120) NOT NULL,
	"gstin" varchar(15),
	"drug_licence_numbers" varchar(300),
	"email" varchar(320),
	"phone" varchar(30),
	"legal_address" text,
	"quotation_validity_days" integer DEFAULT 30 NOT NULL,
	"default_terms" text NOT NULL,
	"authorized_signatory" varchar(160),
	"updated_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "business_settings_singleton_check" CHECK ("business_settings"."singleton"),
	CONSTRAINT "business_settings_validity_check" CHECK ("business_settings"."quotation_validity_days" BETWEEN 1 AND 365)
);
--> statement-breakpoint
CREATE TABLE "categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(120) NOT NULL,
	"slug" varchar(140) NOT NULL,
	"description" text,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "customers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" varchar(320) NOT NULL,
	"full_name" varchar(160) NOT NULL,
	"company_name" varchar(220),
	"phone" varchar(30) NOT NULL,
	"country" varchar(2) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "import_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_file_name" varchar(255) NOT NULL,
	"status" "import_status" NOT NULL,
	"total_rows" integer NOT NULL,
	"invalid_rows" integer NOT NULL,
	"created_by_id" uuid,
	"committed_by_id" uuid,
	"committed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "import_rows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"batch_id" uuid NOT NULL,
	"row_number" integer NOT NULL,
	"raw_data" jsonb NOT NULL,
	"validation_errors" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "medicine_prices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"medicine_id" uuid NOT NULL,
	"currency" varchar(3) DEFAULT 'INR' NOT NULL,
	"unit_price" numeric(12, 2) NOT NULL,
	"gst_rate" numeric(5, 2) DEFAULT '0' NOT NULL,
	"is_current" boolean DEFAULT true NOT NULL,
	"valid_from" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "medicine_prices_currency_check" CHECK ("medicine_prices"."currency" = 'INR'),
	CONSTRAINT "medicine_prices_amount_check" CHECK ("medicine_prices"."unit_price" >= 0 AND "medicine_prices"."gst_rate" >= 0 AND "medicine_prices"."gst_rate" <= 100)
);
--> statement-breakpoint
CREATE TABLE "medicines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sku" varchar(80) NOT NULL,
	"slug" varchar(180) NOT NULL,
	"product_name" varchar(220) NOT NULL,
	"generic_name" varchar(220),
	"strength" varchar(80),
	"dosage_form" varchar(80),
	"manufacturer" varchar(160),
	"composition" text,
	"description" text,
	"pack_size" varchar(80),
	"prescription_required" boolean DEFAULT true NOT NULL,
	"status" "medicine_status" DEFAULT 'draft' NOT NULL,
	"category_id" uuid,
	"created_by_id" uuid,
	"updated_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quotation_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"quotation_id" uuid NOT NULL,
	"medicine_id" uuid,
	"sku_snapshot" varchar(80),
	"product_name_snapshot" varchar(220) NOT NULL,
	"strength_snapshot" varchar(80),
	"pack_size_snapshot" varchar(80),
	"quantity" integer NOT NULL,
	"unit_price" numeric(12, 2) NOT NULL,
	"gst_rate" numeric(5, 2) NOT NULL,
	"line_subtotal" numeric(14, 2) NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quotation_items_values_check" CHECK ("quotation_items"."quantity" BETWEEN 1 AND 1000000 AND "quotation_items"."unit_price" >= 0 AND "quotation_items"."gst_rate" BETWEEN 0 AND 100 AND "quotation_items"."line_subtotal" >= 0)
);
--> statement-breakpoint
CREATE TABLE "quotations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"quote_number" varchar(40) NOT NULL,
	"quote_request_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"status" "quotation_status" DEFAULT 'draft' NOT NULL,
	"currency" varchar(3) DEFAULT 'INR' NOT NULL,
	"subtotal" numeric(14, 2) DEFAULT '0' NOT NULL,
	"discount" numeric(14, 2) DEFAULT '0' NOT NULL,
	"tax_total" numeric(14, 2) DEFAULT '0' NOT NULL,
	"grand_total" numeric(14, 2) DEFAULT '0' NOT NULL,
	"terms_snapshot" text NOT NULL,
	"valid_until" date NOT NULL,
	"sent_at" timestamp with time zone,
	"decided_at" timestamp with time zone,
	"created_by_id" uuid,
	"updated_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quotations_currency_check" CHECK ("quotations"."currency" = 'INR'),
	CONSTRAINT "quotations_totals_check" CHECK ("quotations"."subtotal" >= 0 AND "quotations"."discount" >= 0 AND "quotations"."discount" <= "quotations"."subtotal" AND "quotations"."tax_total" >= 0 AND "quotations"."grand_total" >= 0)
);
--> statement-breakpoint
CREATE TABLE "quote_request_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"quote_request_id" uuid NOT NULL,
	"medicine_id" uuid NOT NULL,
	"product_name" varchar(220) NOT NULL,
	"sku" varchar(80) NOT NULL,
	"requested_quantity" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quote_request_items_quantity_check" CHECK ("quote_request_items"."requested_quantity" BETWEEN 1 AND 1000000)
);
--> statement-breakpoint
CREATE TABLE "quote_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" varchar(32) NOT NULL,
	"customer_id" uuid NOT NULL,
	"status" "quote_request_status" DEFAULT 'submitted' NOT NULL,
	"full_name" varchar(160) NOT NULL,
	"company_name" varchar(220),
	"email" varchar(320) NOT NULL,
	"phone" varchar(30) NOT NULL,
	"country" varchar(2) NOT NULL,
	"city" varchar(100) NOT NULL,
	"address" varchar(500),
	"postal_code" varchar(20),
	"tax_id" varchar(30),
	"notes" text,
	"consent_at" timestamp with time zone NOT NULL,
	"ip_hash" varchar(64),
	"reviewed_by_id" uuid,
	"reviewed_at" timestamp with time zone,
	"notified_email_at" timestamp with time zone,
	"notified_whatsapp_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"key" varchar(200) PRIMARY KEY NOT NULL,
	"count" integer NOT NULL,
	"window_started_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "staff_users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" varchar(320) NOT NULL,
	"name" varchar(160) NOT NULL,
	"password_hash" text NOT NULL,
	"role" "staff_role" DEFAULT 'sales' NOT NULL,
	"mfa_enabled" boolean DEFAULT false NOT NULL,
	"mfa_secret_encrypted" text,
	"active" boolean DEFAULT true NOT NULL,
	"session_version" integer DEFAULT 0 NOT NULL,
	"last_signed_in_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_users_mfa_secret_check" CHECK ("staff_users"."mfa_enabled" = false OR "staff_users"."mfa_secret_encrypted" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_staff_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."staff_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_settings" ADD CONSTRAINT "business_settings_updated_by_id_staff_users_id_fk" FOREIGN KEY ("updated_by_id") REFERENCES "public"."staff_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_created_by_id_staff_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."staff_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_committed_by_id_staff_users_id_fk" FOREIGN KEY ("committed_by_id") REFERENCES "public"."staff_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_rows" ADD CONSTRAINT "import_rows_batch_id_import_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."import_batches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medicine_prices" ADD CONSTRAINT "medicine_prices_medicine_id_medicines_id_fk" FOREIGN KEY ("medicine_id") REFERENCES "public"."medicines"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medicine_prices" ADD CONSTRAINT "medicine_prices_created_by_id_staff_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."staff_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medicines" ADD CONSTRAINT "medicines_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medicines" ADD CONSTRAINT "medicines_created_by_id_staff_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."staff_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medicines" ADD CONSTRAINT "medicines_updated_by_id_staff_users_id_fk" FOREIGN KEY ("updated_by_id") REFERENCES "public"."staff_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotation_items" ADD CONSTRAINT "quotation_items_quotation_id_quotations_id_fk" FOREIGN KEY ("quotation_id") REFERENCES "public"."quotations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotation_items" ADD CONSTRAINT "quotation_items_medicine_id_medicines_id_fk" FOREIGN KEY ("medicine_id") REFERENCES "public"."medicines"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_quote_request_id_quote_requests_id_fk" FOREIGN KEY ("quote_request_id") REFERENCES "public"."quote_requests"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_created_by_id_staff_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."staff_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_updated_by_id_staff_users_id_fk" FOREIGN KEY ("updated_by_id") REFERENCES "public"."staff_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_request_items" ADD CONSTRAINT "quote_request_items_quote_request_id_quote_requests_id_fk" FOREIGN KEY ("quote_request_id") REFERENCES "public"."quote_requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_request_items" ADD CONSTRAINT "quote_request_items_medicine_id_medicines_id_fk" FOREIGN KEY ("medicine_id") REFERENCES "public"."medicines"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_requests" ADD CONSTRAINT "quote_requests_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_requests" ADD CONSTRAINT "quote_requests_reviewed_by_id_staff_users_id_fk" FOREIGN KEY ("reviewed_by_id") REFERENCES "public"."staff_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_logs_created_index" ON "audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "audit_logs_entity_index" ON "audit_logs" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE INDEX "audit_logs_actor_created_index" ON "audit_logs" USING btree ("actor_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "business_settings_singleton_unique" ON "business_settings" USING btree ("singleton");--> statement-breakpoint
CREATE UNIQUE INDEX "categories_slug_unique" ON "categories" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "customers_email_lower_unique" ON "customers" USING btree (lower("email"));--> statement-breakpoint
CREATE INDEX "customers_created_index" ON "customers" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "import_batches_created_index" ON "import_batches" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "import_rows_batch_row_unique" ON "import_rows" USING btree ("batch_id","row_number");--> statement-breakpoint
CREATE UNIQUE INDEX "medicine_prices_one_current_unique" ON "medicine_prices" USING btree ("medicine_id") WHERE "medicine_prices"."is_current";--> statement-breakpoint
CREATE INDEX "medicine_prices_medicine_index" ON "medicine_prices" USING btree ("medicine_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "medicines_sku_unique" ON "medicines" USING btree ("sku");--> statement-breakpoint
CREATE UNIQUE INDEX "medicines_slug_unique" ON "medicines" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "medicines_status_category_index" ON "medicines" USING btree ("status","category_id");--> statement-breakpoint
CREATE INDEX "medicines_product_name_index" ON "medicines" USING btree ("product_name");--> statement-breakpoint
CREATE INDEX "quotation_items_quotation_index" ON "quotation_items" USING btree ("quotation_id");--> statement-breakpoint
CREATE UNIQUE INDEX "quotations_quote_number_unique" ON "quotations" USING btree ("quote_number");--> statement-breakpoint
CREATE UNIQUE INDEX "quotations_one_active_per_request_unique" ON "quotations" USING btree ("quote_request_id") WHERE "quotations"."status" IN ('draft', 'sent', 'accepted');--> statement-breakpoint
CREATE INDEX "quotations_request_index" ON "quotations" USING btree ("quote_request_id");--> statement-breakpoint
CREATE INDEX "quotations_status_created_index" ON "quotations" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "quotations_customer_index" ON "quotations" USING btree ("customer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "quote_request_items_request_medicine_unique" ON "quote_request_items" USING btree ("quote_request_id","medicine_id");--> statement-breakpoint
CREATE UNIQUE INDEX "quote_requests_reference_unique" ON "quote_requests" USING btree ("reference");--> statement-breakpoint
CREATE INDEX "quote_requests_status_created_index" ON "quote_requests" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "quote_requests_customer_index" ON "quote_requests" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "rate_limits_window_index" ON "rate_limits" USING btree ("window_started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "staff_users_email_lower_unique" ON "staff_users" USING btree (lower("email"));