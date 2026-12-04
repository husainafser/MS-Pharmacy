import * as XLSX from "xlsx";
import { z } from "zod";
import { IMAGE_URL_MESSAGE, IMAGE_URL_PATTERN } from "@/features/catalogue/schema";
import { parseMoneyToPaise, parseRateToBasisPoints } from "@/lib/money";

export const MAX_IMPORT_ROWS = 1000;
export const MAX_IMPORT_BYTES = 4 * 1024 * 1024;

/** Accepted column headings (case, spaces and punctuation are ignored). */
const headerAliases: Record<string, keyof ImportRowRaw> = {
  sku: "sku",
  productname: "productName",
  product: "productName",
  name: "productName",
  genericname: "genericName",
  generic: "genericName",
  strength: "strength",
  dosageform: "dosageForm",
  form: "dosageForm",
  manufacturer: "manufacturer",
  packsize: "packSize",
  pack: "packSize",
  category: "category",
  imageurl: "imageUrl",
  image: "imageUrl",
  unitpriceusd: "unitPrice",
  unitpriceinr: "unitPrice",
  unitprice: "unitPrice",
  price: "unitPrice",
  gstrate: "gstRate",
  gst: "gstRate",
  prescriptionrequired: "prescriptionRequired",
  rx: "prescriptionRequired",
  publish: "publish",
  description: "description",
  composition: "composition"
};

export type ImportRowRaw = {
  sku: string;
  productName: string;
  genericName: string;
  strength: string;
  dosageForm: string;
  manufacturer: string;
  packSize: string;
  category: string;
  imageUrl: string;
  unitPrice: string;
  gstRate: string;
  prescriptionRequired: string;
  publish: string;
  description: string;
  composition: string;
};

const emptyRow = (): ImportRowRaw => ({ sku: "", productName: "", genericName: "", strength: "", dosageForm: "", manufacturer: "", packSize: "", category: "", imageUrl: "", unitPrice: "", gstRate: "", prescriptionRequired: "", publish: "", description: "", composition: "" });

export class ImportFileError extends Error {}

/** Parse a CSV (UTF-8) or XLSX file into normalized string rows. */
export function parseCatalogueFile(fileName: string, bytes: Uint8Array): ImportRowRaw[] {
  const isCsv = /\.csv$/i.test(fileName);
  const isXlsx = /\.xlsx$/i.test(fileName);
  if (!isCsv && !isXlsx) throw new ImportFileError("Upload a .csv or .xlsx file.");
  if (bytes.byteLength > MAX_IMPORT_BYTES) throw new ImportFileError("Files must be 4 MB or smaller.");
  let workbook: XLSX.WorkBook;
  if (isXlsx) {
    // XLSX files are ZIP archives and must start with "PK\x03\x04".
    if (!(bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04)) throw new ImportFileError("This does not look like a valid .xlsx file.");
    workbook = XLSX.read(bytes, { type: "array", cellFormula: false, cellHTML: false, sheetRows: MAX_IMPORT_ROWS + 2 });
  } else {
    // Decode as UTF-8 ourselves so "₹" and accented names survive.
    const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes).replace(/^﻿/, "");
    workbook = XLSX.read(text, { type: "string", raw: true, sheetRows: MAX_IMPORT_ROWS + 2 });
  }
  const sheet = workbook.Sheets[workbook.SheetNames[0] ?? ""];
  if (!sheet) throw new ImportFileError("The file has no worksheet.");
  const records = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "", raw: false });
  if (!records.length) throw new ImportFileError("The file has a header row but no data rows.");
  if (records.length > MAX_IMPORT_ROWS) throw new ImportFileError(`Import at most ${MAX_IMPORT_ROWS} rows per file. Split larger catalogues into several files.`);

  const headers = Object.keys(records[0]);
  const mapping = new Map<string, keyof ImportRowRaw>();
  for (const header of headers) {
    const field = headerAliases[header.toLowerCase().replace(/[^a-z0-9]/g, "")];
    if (field) mapping.set(header, field);
  }
  if (![...mapping.values()].includes("sku") || ![...mapping.values()].includes("productName")) {
    throw new ImportFileError("The first row must contain at least the column headings “SKU” and “Product Name”. Download the template for the full list.");
  }
  return records.map((record) => {
    const row = emptyRow();
    for (const [header, field] of mapping) row[field] = String(record[header] ?? "").trim();
    return row;
  });
}

const yesNo = z.string().trim().toLowerCase().transform((value, ctx) => {
  if (!value) return null;
  if (["yes", "y", "true", "1"].includes(value)) return true;
  if (["no", "n", "false", "0"].includes(value)) return false;
  ctx.addIssue({ code: "custom", message: "Use yes or no." });
  return z.NEVER;
});

const text = (max: number) => z.string().trim().max(max, `Max ${max} characters.`).transform((value) => value || null);

export const importRowSchema = z
  .object({
    sku: z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9._-]{1,79}$/, "SKU must be 2–80 letters, numbers, dots, dashes or underscores."),
    productName: z.string().trim().min(2, "Product name is required.").max(220),
    genericName: text(220),
    strength: text(80),
    dosageForm: text(80),
    manufacturer: text(160),
    packSize: text(80),
    category: text(120),
    imageUrl: text(500).refine((value) => value === null || IMAGE_URL_PATTERN.test(value), IMAGE_URL_MESSAGE),
    unitPrice: z.string().trim().transform((value, ctx) => {
      if (!value) return null;
      const paise = parseMoneyToPaise(value);
      if (paise === null) ctx.addIssue({ code: "custom", message: "Price must be an amount like 125 or $125.50." });
      return paise;
    }),
    gstRate: z.string().trim().transform((value, ctx) => {
      if (!value) return null;
      const bp = parseRateToBasisPoints(value);
      if (bp === null) ctx.addIssue({ code: "custom", message: "GST must be between 0 and 100." });
      return bp;
    }),
    prescriptionRequired: yesNo,
    publish: yesNo,
    description: text(5000),
    composition: text(2000)
  })
  .superRefine((row, ctx) => {
    if (row.unitPrice !== null && row.gstRate === null) ctx.addIssue({ code: "custom", path: ["gstRate"], message: "GST rate is required when a price is given (use 0 if exempt)." });
  });

export type ImportRow = z.infer<typeof importRowSchema>;
export type RowError = { field: string; message: string };

export function validateImportRows(rows: ImportRowRaw[]) {
  const seen = new Map<string, number>();
  return rows.map((raw, index) => {
    const rowNumber = index + 2; // +1 for header, +1 for 1-based
    const result = importRowSchema.safeParse(raw);
    const errors: RowError[] = result.success ? [] : result.error.issues.map((issue) => ({ field: issue.path.join(".") || "row", message: issue.message }));
    const sku = raw.sku.trim().toUpperCase();
    if (sku) {
      const first = seen.get(sku);
      if (first) errors.push({ field: "sku", message: `Duplicate SKU — also on row ${first}.` });
      else seen.set(sku, rowNumber);
    }
    return { rowNumber, raw, row: result.success ? result.data : null, errors };
  });
}

export const IMPORT_TEMPLATE_CSV = "SKU,Product Name,Generic Name,Strength,Dosage Form,Manufacturer,Pack Size,Category,Image URL,Unit Price USD,GST Rate,Prescription Required,Publish,Description,Composition\nEXAMPLE-001,Example Product 10 mg,Example generic,10 mg,Tablet,Example Manufacturer,10 x 10,Example category,/products/tablet.svg,12.50,0,yes,no,,\n";
