ALTER TABLE "medicine_prices" DROP CONSTRAINT "medicine_prices_currency_check";--> statement-breakpoint
ALTER TABLE "quotations" DROP CONSTRAINT "quotations_currency_check";--> statement-breakpoint
ALTER TABLE "medicine_prices" ALTER COLUMN "currency" SET DEFAULT 'USD';--> statement-breakpoint
ALTER TABLE "quotations" ALTER COLUMN "currency" SET DEFAULT 'USD';--> statement-breakpoint
ALTER TABLE "medicines" ADD COLUMN "image_url" varchar(500);--> statement-breakpoint
ALTER TABLE "medicine_prices" ADD CONSTRAINT "medicine_prices_currency_check" CHECK ("medicine_prices"."currency" IN ('USD', 'INR'));--> statement-breakpoint
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_currency_check" CHECK ("quotations"."currency" IN ('USD', 'INR'));