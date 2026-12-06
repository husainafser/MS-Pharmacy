import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { medicineFormSchema, slugify } from "@/features/catalogue/schema";
import { ImportFileError, parseCatalogueFile, validateImportRows } from "@/features/imports/validation";
import { linesFromFormData, quotationDraftSchema } from "@/features/quotations/schema";
import { quoteRequestSchema } from "@/features/quote-requests/schema";
import { businessSettingsSchema } from "@/features/settings/schema";
import { passwordSchema } from "@/features/staff/schema";
import { likePattern, pageParam } from "@/lib/pagination";

const uuid = "3f2b8c1e-8a4d-4f5e-9b2a-1c3d4e5f6a7b";
const uuid2 = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";

const validRequest = {
  fullName: "Asha Mehta",
  companyName: "",
  email: "Asha@Example.com ",
  phoneCountry: "IN",
  phone: "98765 43210",
  country: "in",
  city: "Mumbai",
  address: "",
  postalCode: "",
  taxId: "",
  notes: "",
  items: [{ medicineId: uuid, quantity: "5" }],
  consent: true
};

describe("quote request schema", () => {
  it("accepts a minimal international request and normalises it", () => {
    const result = quoteRequestSchema.parse(validRequest);
    expect(result.email).toBe("asha@example.com");
    expect(result.country).toBe("IN");
    expect(result.companyName).toBeNull();
    expect(result.items[0].quantity).toBe(5);
    expect(result.phone).toBe("+91 98765 43210");
  });

  it("validates the phone number against the chosen country code", () => {
    expect(quoteRequestSchema.parse({ ...validRequest, phoneCountry: "GB", phone: "020 7946 0958" }).phone).toBe("+44 20 7946 0958");
    expect(quoteRequestSchema.parse({ ...validRequest, phoneCountry: "AE", phone: "+971 50 123 4567" }).phone).toBe("+971 50 123 4567");
    expect(quoteRequestSchema.safeParse({ ...validRequest, phoneCountry: "GB", phone: "98765 43210" }).success).toBe(false);
    expect(quoteRequestSchema.safeParse({ ...validRequest, phoneCountry: "XX" }).success).toBe(false);
  });

  it("reports an invalid phone together with other errors", () => {
    const result = quoteRequestSchema.safeParse({ ...validRequest, email: "nope", phone: "12" });
    expect(result.success).toBe(false);
    const fields = result.error!.issues.map((issue) => issue.path.join("."));
    expect(fields).toEqual(expect.arrayContaining(["email", "phone"]));
  });

  it.each([
    ["missing name", { fullName: "" }, "fullName"],
    ["bad email", { email: "not-an-email" }, "email"],
    ["short phone", { phone: "12345" }, "phone"],
    ["letters in phone", { phone: "+91 call me" }, "phone"],
    ["unknown country", { country: "XX" }, "country"],
    ["no items", { items: [] }, "items"],
    ["zero quantity", { items: [{ medicineId: uuid, quantity: 0 }] }, "items"],
    ["fractional quantity", { items: [{ medicineId: uuid, quantity: 1.5 }] }, "items"],
    ["duplicate medicine", { items: [{ medicineId: uuid, quantity: 1 }, { medicineId: uuid, quantity: 2 }] }, "items"],
    ["bad medicine id", { items: [{ medicineId: "1; drop table", quantity: 1 }] }, "items"],
    ["no consent", { consent: false }, "consent"],
    ["oversized notes", { notes: "x".repeat(2001) }, "notes"]
  ])("rejects %s", (_label, override, field) => {
    const result = quoteRequestSchema.safeParse({ ...validRequest, ...override });
    expect(result.success).toBe(false);
    expect(result.error!.issues.some((issue) => issue.path[0] === field)).toBe(true);
  });

  it("caps the number of items", () => {
    const items = Array.from({ length: 51 }, (_, i) => ({ medicineId: `3f2b8c1e-8a4d-4f5e-9b2a-${String(i).padStart(12, "0")}`, quantity: 1 }));
    expect(quoteRequestSchema.safeParse({ ...validRequest, items }).success).toBe(false);
  });
});

describe("medicine form schema", () => {
  const base = { productName: "Example 10 mg", sku: "ex-001", slug: "", prescriptionRequired: true, status: "draft", unitPrice: "", gstRate: "" };
  it("uppercases SKU and allows drafts without a price", () => {
    const result = medicineFormSchema.parse(base);
    expect(result.sku).toBe("EX-001");
  });
  it("allows publishing without a price (shown as price on request)", () => {
    expect(medicineFormSchema.safeParse({ ...base, status: "published" }).success).toBe(true);
    expect(medicineFormSchema.safeParse({ ...base, status: "published", unitPrice: "10", gstRate: "12" }).success).toBe(true);
  });
  it("accepts site paths and https image links only", () => {
    expect(medicineFormSchema.parse({ ...base, imageUrl: "/products/tablet.svg" }).imageUrl).toBe("/products/tablet.svg");
    expect(medicineFormSchema.parse({ ...base, imageUrl: "https://cdn.example.com/a.png" }).imageUrl).toBe("https://cdn.example.com/a.png");
    expect(medicineFormSchema.parse({ ...base, imageUrl: "" }).imageUrl).toBeNull();
    for (const bad of ["http://example.com/a.png", "javascript:alert(1)", "//evil.example/a.png", "products/a.png"]) {
      expect(medicineFormSchema.safeParse({ ...base, imageUrl: bad }).success).toBe(false);
    }
  });
  it("requires GST with a price and validates amounts", () => {
    expect(medicineFormSchema.safeParse({ ...base, unitPrice: "10" }).success).toBe(false);
    expect(medicineFormSchema.safeParse({ ...base, unitPrice: "-10", gstRate: "12" }).success).toBe(false);
    expect(medicineFormSchema.safeParse({ ...base, unitPrice: "10", gstRate: "150" }).success).toBe(false);
  });
  it("rejects unsafe slugs and SKUs", () => {
    expect(medicineFormSchema.safeParse({ ...base, slug: "../admin" }).success).toBe(false);
    expect(medicineFormSchema.safeParse({ ...base, sku: "a b" }).success).toBe(false);
  });
  it("slugifies names", () => {
    expect(slugify("Paracétamol 500 mg / Tablets")).toBe("paracetamol-500-mg-tablets");
  });
});

describe("quotation draft schema", () => {
  it("reads indexed line fields from FormData in order", () => {
    const form = new FormData();
    form.set("lines.1.id", uuid2);
    form.set("lines.0.id", uuid);
    form.set("lines.0.quantity", "2");
    form.set("lines.1.quantity", "3");
    form.set("lines.__proto__.id", "x");
    expect(linesFromFormData(form)).toEqual([{ id: uuid, quantity: "2" }, { id: uuid2, quantity: "3" }]);
  });
  it("validates prices, GST and discount", () => {
    const valid = { quotationId: uuid, lines: [{ id: uuid2, quantity: "2", unitPrice: "10.50", gstRate: "12" }], discount: "", validUntil: "2030-01-01", terms: "Payment in advance." };
    expect(quotationDraftSchema.parse(valid).discount).toBe("0");
    expect(quotationDraftSchema.safeParse({ ...valid, lines: [{ ...valid.lines[0], unitPrice: "abc" }] }).success).toBe(false);
    expect(quotationDraftSchema.safeParse({ ...valid, discount: "-1" }).success).toBe(false);
  });
});

describe("password policy", () => {
  it("requires 12+ characters and rejects common or repetitive passwords", () => {
    expect(passwordSchema.safeParse("short").success).toBe(false);
    expect(passwordSchema.safeParse("Admin@123456").success).toBe(false);
    expect(passwordSchema.safeParse("aaaaaaaaaaaaaa").success).toBe(false);
    expect(passwordSchema.safeParse("correct horse battery").success).toBe(true);
  });
});

describe("business settings schema", () => {
  it("normalises contact details and rejects bad links", () => {
    const base = { legalName: "Example Pvt Ltd", displayName: "Example", gstin: "", drugLicenceNumbers: "", email: "", phone: "", legalAddress: "", quotationValidityDays: "30", defaultTerms: "Payment terms apply.", authorizedSignatory: "" };
    const ok = businessSettingsSchema.parse({ ...base, contactName: "Mohammed", phone: "+919322778731", secondaryPhone: "+91 90578 16188", whatsappUrl: "https://wa.me/message/7VOUY2AMOLSVC1", telegram: "Mohdysw21", email: "a@example.com" });
    expect(ok).toMatchObject({ contactName: "Mohammed", whatsappUrl: "https://wa.me/message/7VOUY2AMOLSVC1", telegram: "@Mohdysw21" });
    expect(businessSettingsSchema.parse(base)).toMatchObject({ contactName: null, secondaryPhone: null, whatsappUrl: null, telegram: null });
    expect(businessSettingsSchema.safeParse({ ...base, whatsappUrl: "javascript:alert(1)" }).success).toBe(false);
    expect(businessSettingsSchema.safeParse({ ...base, whatsappUrl: "https://evil.example/wa.me" }).success).toBe(false);
    expect(businessSettingsSchema.safeParse({ ...base, telegram: "a b" }).success).toBe(false);
  });

  it("validates GSTIN format", () => {
    const base = { legalName: "Example Pvt Ltd", displayName: "Example", gstin: "", drugLicenceNumbers: "", email: "", phone: "", legalAddress: "", quotationValidityDays: "30", defaultTerms: "Payment terms apply.", authorizedSignatory: "" };
    expect(businessSettingsSchema.safeParse(base).success).toBe(true);
    expect(businessSettingsSchema.safeParse({ ...base, gstin: "27AAPFU0939F1ZV" }).success).toBe(true);
    expect(businessSettingsSchema.safeParse({ ...base, gstin: "INVALID" }).success).toBe(false);
  });
});

describe("catalogue import", () => {
  const csv = (text: string) => new TextEncoder().encode(text);

  it("decodes UTF-8 CSV including the rupee sign", () => {
    const rows = parseCatalogueFile("a.csv", csv("SKU,Product Name,Unit Price INR,GST Rate,Publish\nA-1,Alpha,₹150.00,12,yes\n"));
    expect(rows[0]).toMatchObject({ sku: "A-1", productName: "Alpha", unitPrice: "₹150.00", gstRate: "12", publish: "yes" });
    const [result] = validateImportRows(rows);
    expect(result.errors).toEqual([]);
    expect(result.row?.unitPrice).toBe(15000n);
  });

  it("accepts flexible headings and blank optional prices", () => {
    const rows = parseCatalogueFile("a.csv", csv("sku,product,price,gst\nB-1,Beta,,\n"));
    expect(validateImportRows(rows)[0].errors).toEqual([]);
  });

  it("reports duplicate SKUs and missing GST, and allows publishing without a price", () => {
    const rows = parseCatalogueFile("a.csv", csv("SKU,Product Name,Unit Price INR,GST Rate,Publish\nC-1,Gamma,10,,no\nC-1,Gamma 2,,,yes\n"));
    const [first, second] = validateImportRows(rows);
    expect(first.errors.map((e) => e.field)).toContain("gstRate");
    expect(second.errors.map((e) => e.message).join(" ")).toMatch(/Duplicate SKU/);
    expect(second.errors.map((e) => e.field)).not.toContain("unitPrice");
  });

  it("parses XLSX files", () => {
    const sheet = XLSX.utils.aoa_to_sheet([["SKU", "Product Name", "Unit Price INR", "GST Rate"], ["D-1", "Delta", 99.5, 5]]);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Sheet1");
    const bytes = new Uint8Array(XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer);
    const [row] = validateImportRows(parseCatalogueFile("a.xlsx", bytes));
    expect(row.errors).toEqual([]);
    expect(row.row?.unitPrice).toBe(9950n);
  });

  it("rejects wrong file types, fake XLSX and files without required headings", () => {
    expect(() => parseCatalogueFile("a.exe", csv("x"))).toThrow(ImportFileError);
    expect(() => parseCatalogueFile("a.xlsx", csv("SKU,Product Name\n"))).toThrow(/valid .xlsx/);
    expect(() => parseCatalogueFile("a.csv", csv("Name,Price\nX,1\n"))).toThrow(/SKU/);
  });
});

describe("pagination helpers", () => {
  it("escapes LIKE wildcards", () => {
    expect(likePattern("50%_off\\")).toBe("%50\\%\\_off\\\\%");
  });
  it("sanitises page numbers", () => {
    expect(pageParam("3")).toBe(3);
    expect(pageParam("-1")).toBe(1);
    expect(pageParam("abc")).toBe(1);
    expect(pageParam(["2", "9"])).toBe(2);
  });
});
