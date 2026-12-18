import { IMPORT_TEMPLATE_CSV } from "@/features/imports/template";
import type { ImportTemplateFile } from "./import-template.types";

const BYTE_ORDER_MARK = "\uFEFF";

export function getImportTemplate(): ImportTemplateFile {
  return {
    filename: "medicine-import-template.csv",
    contentType: "text/csv; charset=utf-8",
    content: `${BYTE_ORDER_MARK}${IMPORT_TEMPLATE_CSV}`
  };
}
