CREATE TABLE "medicine_images" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"medicine_id" uuid NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"content_type" varchar(20) NOT NULL,
	"data" "bytea" NOT NULL,
	"byte_size" integer NOT NULL,
	"thumb_content_type" varchar(20) NOT NULL,
	"thumb_data" "bytea" NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"original_name" varchar(255),
	"created_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "medicine_images_content_type_check" CHECK ("medicine_images"."content_type" IN ('image/jpeg', 'image/png', 'image/webp') AND "medicine_images"."thumb_content_type" IN ('image/jpeg', 'image/png', 'image/webp')),
	CONSTRAINT "medicine_images_size_check" CHECK ("medicine_images"."byte_size" > 0 AND "medicine_images"."width" > 0 AND "medicine_images"."height" > 0)
);
--> statement-breakpoint
ALTER TABLE "medicine_images" ADD CONSTRAINT "medicine_images_medicine_id_medicines_id_fk" FOREIGN KEY ("medicine_id") REFERENCES "public"."medicines"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medicine_images" ADD CONSTRAINT "medicine_images_created_by_id_staff_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."staff_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "medicine_images_medicine_position_index" ON "medicine_images" USING btree ("medicine_id","position");