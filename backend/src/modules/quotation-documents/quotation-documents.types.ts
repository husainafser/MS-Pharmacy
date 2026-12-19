export type QuotationPdfResult =
  | { kind: "not_found" }
  | { kind: "ok"; buffer: Uint8Array; filename: string };
