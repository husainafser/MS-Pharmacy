import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar
} from "drizzle-orm/pg-core";

export const staffRole = pgEnum("staff_role", ["super_admin", "sales", "catalogue_manager"]);
export const medicineStatus = pgEnum("medicine_status", ["draft", "published", "archived"]);
export const quoteRequestStatus = pgEnum("quote_request_status", ["submitted", "under_review", "converted", "closed"]);
export const quotationStatus = pgEnum("quotation_status", ["draft", "sent", "accepted", "rejected", "expired", "cancelled"]);
export const importStatus = pgEnum("import_status", ["validated", "has_errors", "committed", "discarded"]);

const createdAt = timestamp("created_at", { withTimezone: true }).defaultNow().notNull();

/** Raw binary column (Postgres bytea) for uploaded image files. */
const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });
const updatedAt = timestamp("updated_at", { withTimezone: true }).defaultNow().notNull();

export const staffUsers = pgTable("staff_users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: varchar("email", { length: 320 }).notNull(),
  name: varchar("name", { length: 160 }).notNull(),
  passwordHash: text("password_hash").notNull(),
  role: staffRole("role").notNull().default("sales"),
  mfaEnabled: boolean("mfa_enabled").notNull().default(false),
  mfaSecretEncrypted: text("mfa_secret_encrypted"),
  active: boolean("active").notNull().default(true),
  /** Incremented on password reset, deactivation or role change to revoke existing sessions. */
  sessionVersion: integer("session_version").notNull().default(0),
  lastSignedInAt: timestamp("last_signed_in_at", { withTimezone: true }),
  createdAt,
  updatedAt
}, (table) => [
  uniqueIndex("staff_users_email_lower_unique").on(sql`lower(${table.email})`),
  check("staff_users_mfa_secret_check", sql`${table.mfaEnabled} = false OR ${table.mfaSecretEncrypted} IS NOT NULL`)
]);

export const categories = pgTable("categories", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  slug: varchar("slug", { length: 140 }).notNull(),
  description: text("description"),
  active: boolean("active").notNull().default(true),
  createdAt,
  updatedAt
}, (table) => [uniqueIndex("categories_slug_unique").on(table.slug)]);

export const medicines = pgTable("medicines", {
  id: uuid("id").defaultRandom().primaryKey(),
  sku: varchar("sku", { length: 80 }).notNull(),
  slug: varchar("slug", { length: 180 }).notNull(),
  productName: varchar("product_name", { length: 220 }).notNull(),
  genericName: varchar("generic_name", { length: 220 }),
  strength: varchar("strength", { length: 80 }),
  dosageForm: varchar("dosage_form", { length: 80 }),
  manufacturer: varchar("manufacturer", { length: 160 }),
  composition: text("composition"),
  description: text("description"),
  packSize: varchar("pack_size", { length: 80 }),
  /** Site-relative path (e.g. /products/tablet.svg) or an https:// URL. */
  imageUrl: varchar("image_url", { length: 500 }),
  prescriptionRequired: boolean("prescription_required").notNull().default(true),
  status: medicineStatus("status").notNull().default("draft"),
  categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
  createdById: uuid("created_by_id").references(() => staffUsers.id, { onDelete: "set null" }),
  updatedById: uuid("updated_by_id").references(() => staffUsers.id, { onDelete: "set null" }),
  createdAt,
  updatedAt
}, (table) => [
  uniqueIndex("medicines_sku_unique").on(table.sku),
  uniqueIndex("medicines_slug_unique").on(table.slug),
  index("medicines_status_category_index").on(table.status, table.categoryId),
  index("medicines_product_name_index").on(table.productName)
]);

export const medicinePrices = pgTable("medicine_prices", {
  id: uuid("id").defaultRandom().primaryKey(),
  medicineId: uuid("medicine_id").notNull().references(() => medicines.id, { onDelete: "restrict" }),
  currency: varchar("currency", { length: 3 }).notNull().default("USD"),
  unitPrice: numeric("unit_price", { precision: 12, scale: 2 }).notNull(),
  gstRate: numeric("gst_rate", { precision: 5, scale: 2 }).notNull().default("0"),
  isCurrent: boolean("is_current").notNull().default(true),
  validFrom: timestamp("valid_from", { withTimezone: true }).defaultNow().notNull(),
  createdById: uuid("created_by_id").references(() => staffUsers.id, { onDelete: "set null" }),
  createdAt
}, (table) => [
  uniqueIndex("medicine_prices_one_current_unique").on(table.medicineId).where(sql`${table.isCurrent}`),
  index("medicine_prices_medicine_index").on(table.medicineId, table.createdAt),
  check("medicine_prices_currency_check", sql`${table.currency} IN ('USD', 'INR')`),
  check("medicine_prices_amount_check", sql`${table.unitPrice} >= 0 AND ${table.gstRate} >= 0 AND ${table.gstRate} <= 100`)
]);

export const IMAGE_CONTENT_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/**
 * Product photos uploaded in the admin. Stored in Postgres so the site needs no extra
 * file storage. Rows are immutable (replace = delete + upload), so they can be cached forever.
 */
export const medicineImages = pgTable("medicine_images", {
  id: uuid("id").defaultRandom().primaryKey(),
  medicineId: uuid("medicine_id").notNull().references(() => medicines.id, { onDelete: "cascade" }),
  /** 0 = main picture shown on cards. */
  position: integer("position").notNull().default(0),
  contentType: varchar("content_type", { length: 20 }).notNull(),
  data: bytea("data").notNull(),
  byteSize: integer("byte_size").notNull(),
  thumbContentType: varchar("thumb_content_type", { length: 20 }).notNull(),
  thumbData: bytea("thumb_data").notNull(),
  width: integer("width").notNull(),
  height: integer("height").notNull(),
  originalName: varchar("original_name", { length: 255 }),
  createdById: uuid("created_by_id").references(() => staffUsers.id, { onDelete: "set null" }),
  createdAt
}, (table) => [
  index("medicine_images_medicine_position_index").on(table.medicineId, table.position),
  check("medicine_images_content_type_check", sql`${table.contentType} IN ('image/jpeg', 'image/png', 'image/webp') AND ${table.thumbContentType} IN ('image/jpeg', 'image/png', 'image/webp')`),
  check("medicine_images_size_check", sql`${table.byteSize} > 0 AND ${table.width} > 0 AND ${table.height} > 0`)
]);

/** One row per distinct email. Never overwritten by public submissions; each request keeps its own snapshot. */
export const customers = pgTable("customers", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: varchar("email", { length: 320 }).notNull(),
  fullName: varchar("full_name", { length: 160 }).notNull(),
  companyName: varchar("company_name", { length: 220 }),
  phone: varchar("phone", { length: 30 }).notNull(),
  country: varchar("country", { length: 2 }).notNull(),
  createdAt,
  updatedAt
}, (table) => [
  uniqueIndex("customers_email_lower_unique").on(sql`lower(${table.email})`),
  index("customers_created_index").on(table.createdAt)
]);

export const quoteRequests = pgTable("quote_requests", {
  id: uuid("id").defaultRandom().primaryKey(),
  reference: varchar("reference", { length: 32 }).notNull(),
  customerId: uuid("customer_id").notNull().references(() => customers.id, { onDelete: "restrict" }),
  status: quoteRequestStatus("status").notNull().default("submitted"),
  // Contact details exactly as submitted with this request.
  fullName: varchar("full_name", { length: 160 }).notNull(),
  companyName: varchar("company_name", { length: 220 }),
  email: varchar("email", { length: 320 }).notNull(),
  phone: varchar("phone", { length: 30 }).notNull(),
  country: varchar("country", { length: 2 }).notNull(),
  city: varchar("city", { length: 100 }).notNull(),
  address: varchar("address", { length: 500 }),
  postalCode: varchar("postal_code", { length: 20 }),
  taxId: varchar("tax_id", { length: 30 }),
  notes: text("notes"),
  consentAt: timestamp("consent_at", { withTimezone: true }).notNull(),
  ipHash: varchar("ip_hash", { length: 64 }),
  reviewedById: uuid("reviewed_by_id").references(() => staffUsers.id, { onDelete: "set null" }),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  notifiedEmailAt: timestamp("notified_email_at", { withTimezone: true }),
  notifiedWhatsappAt: timestamp("notified_whatsapp_at", { withTimezone: true }),
  createdAt,
  updatedAt
}, (table) => [
  uniqueIndex("quote_requests_reference_unique").on(table.reference),
  index("quote_requests_status_created_index").on(table.status, table.createdAt),
  index("quote_requests_customer_index").on(table.customerId)
]);

export const quoteRequestItems = pgTable("quote_request_items", {
  id: uuid("id").defaultRandom().primaryKey(),
  quoteRequestId: uuid("quote_request_id").notNull().references(() => quoteRequests.id, { onDelete: "cascade" }),
  medicineId: uuid("medicine_id").notNull().references(() => medicines.id, { onDelete: "restrict" }),
  productName: varchar("product_name", { length: 220 }).notNull(),
  sku: varchar("sku", { length: 80 }).notNull(),
  requestedQuantity: integer("requested_quantity").notNull(),
  createdAt
}, (table) => [
  uniqueIndex("quote_request_items_request_medicine_unique").on(table.quoteRequestId, table.medicineId),
  check("quote_request_items_quantity_check", sql`${table.requestedQuantity} BETWEEN 1 AND 1000000`)
]);

export const quotations = pgTable("quotations", {
  id: uuid("id").defaultRandom().primaryKey(),
  quoteNumber: varchar("quote_number", { length: 40 }).notNull(),
  quoteRequestId: uuid("quote_request_id").notNull().references(() => quoteRequests.id, { onDelete: "restrict" }),
  customerId: uuid("customer_id").notNull().references(() => customers.id, { onDelete: "restrict" }),
  status: quotationStatus("status").notNull().default("draft"),
  currency: varchar("currency", { length: 3 }).notNull().default("USD"),
  subtotal: numeric("subtotal", { precision: 14, scale: 2 }).notNull().default("0"),
  discount: numeric("discount", { precision: 14, scale: 2 }).notNull().default("0"),
  taxTotal: numeric("tax_total", { precision: 14, scale: 2 }).notNull().default("0"),
  grandTotal: numeric("grand_total", { precision: 14, scale: 2 }).notNull().default("0"),
  termsSnapshot: text("terms_snapshot").notNull(),
  validUntil: date("valid_until").notNull(),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
  createdById: uuid("created_by_id").references(() => staffUsers.id, { onDelete: "set null" }),
  updatedById: uuid("updated_by_id").references(() => staffUsers.id, { onDelete: "set null" }),
  createdAt,
  updatedAt
}, (table) => [
  uniqueIndex("quotations_quote_number_unique").on(table.quoteNumber),
  // At most one active quotation per request; rejected/expired/cancelled ones are kept as history.
  uniqueIndex("quotations_one_active_per_request_unique").on(table.quoteRequestId).where(sql`${table.status} IN ('draft', 'sent', 'accepted')`),
  index("quotations_request_index").on(table.quoteRequestId),
  index("quotations_status_created_index").on(table.status, table.createdAt),
  index("quotations_customer_index").on(table.customerId),
  check("quotations_currency_check", sql`${table.currency} IN ('USD', 'INR')`),
  check("quotations_totals_check", sql`${table.subtotal} >= 0 AND ${table.discount} >= 0 AND ${table.discount} <= ${table.subtotal} AND ${table.taxTotal} >= 0 AND ${table.grandTotal} >= 0`)
]);

export const quotationItems = pgTable("quotation_items", {
  id: uuid("id").defaultRandom().primaryKey(),
  quotationId: uuid("quotation_id").notNull().references(() => quotations.id, { onDelete: "cascade" }),
  medicineId: uuid("medicine_id").references(() => medicines.id, { onDelete: "set null" }),
  skuSnapshot: varchar("sku_snapshot", { length: 80 }),
  productNameSnapshot: varchar("product_name_snapshot", { length: 220 }).notNull(),
  strengthSnapshot: varchar("strength_snapshot", { length: 80 }),
  packSizeSnapshot: varchar("pack_size_snapshot", { length: 80 }),
  quantity: integer("quantity").notNull(),
  unitPrice: numeric("unit_price", { precision: 12, scale: 2 }).notNull(),
  gstRate: numeric("gst_rate", { precision: 5, scale: 2 }).notNull(),
  /** quantity × unit price, before discount and tax */
  lineSubtotal: numeric("line_subtotal", { precision: 14, scale: 2 }).notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt
}, (table) => [
  index("quotation_items_quotation_index").on(table.quotationId),
  check("quotation_items_values_check", sql`${table.quantity} BETWEEN 1 AND 1000000 AND ${table.unitPrice} >= 0 AND ${table.gstRate} BETWEEN 0 AND 100 AND ${table.lineSubtotal} >= 0`)
]);

/** Append-only: UPDATE and DELETE are blocked by a database trigger (see migrations). */
export const auditLogs = pgTable("audit_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  actorId: uuid("actor_id").references(() => staffUsers.id, { onDelete: "set null" }),
  action: varchar("action", { length: 100 }).notNull(),
  entityType: varchar("entity_type", { length: 80 }).notNull(),
  entityId: uuid("entity_id"),
  metadata: jsonb("metadata").notNull().default({}),
  ipHash: varchar("ip_hash", { length: 64 }),
  createdAt
}, (table) => [
  index("audit_logs_created_index").on(table.createdAt),
  index("audit_logs_entity_index").on(table.entityType, table.entityId),
  index("audit_logs_actor_created_index").on(table.actorId, table.createdAt)
]);

export const importBatches = pgTable("import_batches", {
  id: uuid("id").defaultRandom().primaryKey(),
  sourceFileName: varchar("source_file_name", { length: 255 }).notNull(),
  status: importStatus("status").notNull(),
  totalRows: integer("total_rows").notNull(),
  invalidRows: integer("invalid_rows").notNull(),
  createdById: uuid("created_by_id").references(() => staffUsers.id, { onDelete: "set null" }),
  committedById: uuid("committed_by_id").references(() => staffUsers.id, { onDelete: "set null" }),
  committedAt: timestamp("committed_at", { withTimezone: true }),
  createdAt
}, (table) => [index("import_batches_created_index").on(table.createdAt)]);

export const importRows = pgTable("import_rows", {
  id: uuid("id").defaultRandom().primaryKey(),
  batchId: uuid("batch_id").notNull().references(() => importBatches.id, { onDelete: "cascade" }),
  rowNumber: integer("row_number").notNull(),
  rawData: jsonb("raw_data").notNull(),
  validationErrors: jsonb("validation_errors").notNull().default([]),
  createdAt
}, (table) => [uniqueIndex("import_rows_batch_row_unique").on(table.batchId, table.rowNumber)]);

export const businessSettings = pgTable("business_settings", {
  id: uuid("id").defaultRandom().primaryKey(),
  /** Always true; the unique index makes this a single-row table. */
  singleton: boolean("singleton").notNull().default(true),
  legalName: varchar("legal_name", { length: 220 }).notNull(),
  displayName: varchar("display_name", { length: 120 }).notNull(),
  gstin: varchar("gstin", { length: 15 }),
  drugLicenceNumbers: varchar("drug_licence_numbers", { length: 300 }),
  email: varchar("email", { length: 320 }),
  phone: varchar("phone", { length: 30 }),
  /** Public contact details shown on the Contact page and in the footer. */
  contactName: varchar("contact_name", { length: 120 }),
  secondaryPhone: varchar("secondary_phone", { length: 30 }),
  whatsappUrl: varchar("whatsapp_url", { length: 300 }),
  telegram: varchar("telegram", { length: 64 }),
  legalAddress: text("legal_address"),
  quotationValidityDays: integer("quotation_validity_days").notNull().default(30),
  defaultTerms: text("default_terms").notNull(),
  authorizedSignatory: varchar("authorized_signatory", { length: 160 }),
  updatedById: uuid("updated_by_id").references(() => staffUsers.id, { onDelete: "set null" }),
  createdAt,
  updatedAt
}, (table) => [
  uniqueIndex("business_settings_singleton_unique").on(table.singleton),
  check("business_settings_singleton_check", sql`${table.singleton}`),
  check("business_settings_validity_check", sql`${table.quotationValidityDays} BETWEEN 1 AND 365`)
]);

/** Fixed-window rate limit counters (replaces Upstash so only Postgres is required). */
export const rateLimits = pgTable("rate_limits", {
  key: varchar("key", { length: 200 }).primaryKey(),
  count: integer("count").notNull(),
  windowStartedAt: timestamp("window_started_at", { withTimezone: true }).notNull()
}, (table) => [index("rate_limits_window_index").on(table.windowStartedAt)]);
