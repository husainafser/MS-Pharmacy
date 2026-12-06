ALTER TABLE "business_settings" ADD COLUMN "contact_name" varchar(120);--> statement-breakpoint
ALTER TABLE "business_settings" ADD COLUMN "secondary_phone" varchar(30);--> statement-breakpoint
ALTER TABLE "business_settings" ADD COLUMN "whatsapp_url" varchar(300);--> statement-breakpoint
ALTER TABLE "business_settings" ADD COLUMN "telegram" varchar(64);--> statement-breakpoint
-- Public contact details supplied by the owner. Only empty fields are filled, so anything
-- already entered in Admin → Settings is kept. Edit them later in Admin → Settings.
INSERT INTO "business_settings" ("legal_name", "display_name", "default_terms", "quotation_validity_days")
SELECT 'MS Pharma Impex', 'MS Pharma Impex', 'TODO: replace with your reviewed commercial terms (payment, delivery, taxes, validity) before sending quotations.', 30
WHERE NOT EXISTS (SELECT 1 FROM "business_settings");--> statement-breakpoint
UPDATE "business_settings" SET
  "contact_name" = COALESCE(NULLIF("contact_name", ''), 'Mohammed'),
  "phone" = COALESCE(NULLIF("phone", ''), '+91 93227 78731'),
  "secondary_phone" = COALESCE(NULLIF("secondary_phone", ''), '+91 90578 16188'),
  "whatsapp_url" = COALESCE(NULLIF("whatsapp_url", ''), 'https://wa.me/message/7VOUY2AMOLSVC1'),
  "telegram" = COALESCE(NULLIF("telegram", ''), '@Mohdysw21'),
  "email" = COALESCE(NULLIF("email", ''), 'mohdysw21@gmail.com');
