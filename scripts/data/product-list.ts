/**
 * Turns the owner's "Product List.xlsx" (columns: Sr no, Product Name, Pack size, Prices $)
 * into catalogue rows. Categories, dosage forms and pictures are best-guess starting
 * values that staff are expected to review and change in Admin → Catalogue.
 *
 * Pure functions only (no database) so the rules can be unit-tested.
 */
import { paiseToDecimal, parseMoneyToPaise } from "../../src/lib/money";

export type ParsedProduct = {
  /** Spreadsheet row number (1-based, header is row 1). */
  rowNumber: number;
  group: number;
  sku: string;
  productName: string;
  strength: string | null;
  dosageForm: string;
  packSize: string | null;
  category: string;
  imageUrl: string;
  prescriptionRequired: boolean;
  /** Decimal string in USD, or null for "price on request". */
  unitPrice: string | null;
};

export type SkippedRow = { rowNumber: number; reason: string; values: unknown[] };

/** First matching rule wins, so more specific rules come first. */
const CATEGORY_RULES: [string, RegExp][] = [
  ["Ophthalmology", /\beye\b|opthalmic|ophthalmic|bimatoprost|latanoprost|ripasudil|netarsudil|lifitegrast/i],
  ["Veterinary", /veterinary|oclacitinib|pimobendan|afoxolaner|nexguard|simparica|bravecto|revolution|carprofen|xylazine|pentosan/i],
  ["Dermatology & Aesthetics", /monobenzone|tretinoin|adapelene|adapalene|isotretinoin|tacrolimus (?:ointment|cream|solution)|hydroquinone|imiquimod|azaleic|azelaic|tazarotene|clobetasol|tenovate|eflornithine|glutathi|placentrex|juvederm|fluorouracil|clindamycin cream|acyclovir (?:cream|ointment)|triamcinolone acetenoide cream|permethrin/i],
  ["Hair Care", /minoxidil|finasteride|finpecia|dutasteride/i],
  ["Men's Health", /tadalafil|tadarise|sildenafil|vardenafil|avanafil|dapoxetine|alprostadil|apomorphine/i],
  ["Hormones & Performance", /testosterone|boldenone|nandrolone|deca durabolin|trenbolone|drostanolone|stanozolol|oxandrolone|methenolone|mesterolone|oxymetholone|methandienone|dianabol|sustanon|clenbuterol|somatropin|enclomiphene/i],
  ["Women's Health & Fertility", /estradiol|progester|endometrin|elagolix|mifepristone|cabergolin|premarin|yasmin|estriol|\bhcg\b|menotrophin/i],
  ["Oncology", /cabozantinib|ribociclib|anastrozole|letrozole|tamoxifen|exemestane|ibrutinib|osimertinib|sorafenib|imatinib|erdafitinib|enzalutamide|afatinib|palbociclib|niraparib|hydroxyurea|mitomycin|pembrolizumab|abiraterone|oxaliplatin|nivolumab|acalabrutinib|leucovorin|relugolix|lupride/i],
  ["HIV & Antivirals", /dolutegravir|lamivudine|bictegravir|tenofovir|emtricitabine|maraviroc|paxlovid|nirmatrelvir|acyclovir|fevipiravir|favipiravir|oseltamivir/i],
  ["Antiparasitic & Antimalarial", /ivermectin|fenbendazole|mebendazole|niclosamide|levamisole|praziquantel|albendazole|triclabendazole|artesunate|atovaquone/i],
  ["Gastroenterology", /dexlansoprazole|vonoprazan|ondansetron|linaclotide|rebamipide|rifaximin|drotaverine|glycopyrrolate \d+ mg/i],
  ["Antibiotics & Antifungals", /clindamycin|metronidazole|doxycycline|vancomycin|trimethoprim|ampicillin|azithromycin|amoxicillin|ciprofloxacin|cephalexin|ceftriaxone|fluconazole/i],
  ["Immunology & Transplant", /tacrolimus|sirolimus|cyclosporine|tofacitinib|methotrexate|immunoglubulin|immunoglobulin|eltrombopag|erythropoietin/i],
  ["Bone Health", /teriparatide|romosozumab|denosumab|risedronate|zoledronic|raloxifene/i],
  ["Neurology & Mental Health", /gabapentin|pregabalin|zopiclone|eszopiclone|naltrexone|bupropion|modafinil|modasafe|lithium|tianeptine|atomoxetin|agomelatine|lemborexant|sertraline|diazepam|etifoxine|pramipexole|rizatriptan|betahistine|melatonin/i],
  ["Pain & Inflammation", /carisoprodol|cyclobenzaprine|baclofen|tapentadol|flupirtine|meloxicam|celecoxib|etoricoxib|aceclofenac|prednisolone|dexamethasone|triamcinolone/i],
  ["Respiratory & Allergy", /asthalin|albuterol|budesonide|trelegy|glycopyrrolate \d+ ?ug|inhaler|azelastine|roflumilast|acetylcysteine|nintedanib|cyproheptadine|promethazine/i],
  ["Cardiovascular", /apixaban|rivaroxaban|enoxaparin|ezetimibe|rosuvastatin|bempedoic|nebivolol|propranolol|telmisartan|candesartan|furosemide|nitroglycerin|coenzyme/i],
  ["Diabetes, Thyroid & Weight", /semaglutide|metformin|sitagliptin|dapagliflozin|empagliflozin|linagliptin|imeglimin|acarbose|humalog|liothyronine|levothyroxine|diabetes|orlistat|carnitine/i]
];
export const FALLBACK_CATEGORY = "Specialty & Other";

/** Medicines that are injectables even though the name or pack does not say so. */
const KNOWN_INJECTABLES = /enoxaparin|oxaliplatin|nivolumab|pembrolizumab|keytruda|romosozumab|lupride|humalog|ceftriaxone|mitomycin|immunoglubulin|immunoglobulin|zoledronic|denosumab|teriparatide|alprostadil|erythropoietin|\bhcg\b|menotrophin|sustanon|deca durabolin|somatropin|bacteriostatic water|pentosan|xylazine/i;

/** Best-guess dosage form from the product name and pack size. */
export function detectDosageForm(name: string, pack: string, category: string): string {
  const text = `${name} ${pack}`;
  if (/juvederm/i.test(name)) return "Dermal filler";
  if (/\binj\b|injection|prefilled|pre filled|depot/i.test(text)) return "Injection";
  if (/devices?\b/i.test(name)) return "Device";
  if (/soap|face wash/i.test(name)) return "Soap";
  if (/eye ointment/i.test(name)) return "Eye ointment";
  if (/\beye\b|opthalmic|ophthalmic/i.test(name)) return "Eye drops";
  if (/nebulizer/i.test(name)) return "Nebuliser suspension";
  if (/inhaler|inhalet|formeterol|formoterol/i.test(name)) return "Inhaler";
  if (/spray/i.test(name)) return "Nasal spray";
  if (/jell?y/i.test(name)) return "Oral jelly";
  if (/strips/i.test(name)) return "Oral strip";
  if (/suppositor/i.test(name)) return "Suppository";
  if (/chweable|chewable|chews/i.test(name)) return "Chewable tablet";
  if (category === "Veterinary" && /topical|revolution/i.test(name)) return "Spot-on solution";
  if (category === "Veterinary" && /simparica|bravecto/i.test(name)) return "Chewable tablet";
  if (/cream|eflornithine$/i.test(name)) return "Cream";
  if (/ointment/i.test(name)) return "Ointment";
  if (/\bgel\b/i.test(name)) return "Gel";
  if (/paste/i.test(name)) return "Oral paste";
  if (/lotion/i.test(name)) return "Lotion";
  if (/syrup/i.test(name)) return "Syrup";
  if (/solution|topical/i.test(name)) return "Solution";
  if (/capsule|vancomycin|cephalexin/i.test(name)) return "Capsule";
  if (KNOWN_INJECTABLES.test(name) || /mg\/ml|\d\s*iu\b|\bvials?\b|ampl|\bpen\b/i.test(text)) return "Injection";
  if (category === "Ophthalmology") return "Eye drops";
  if (/\btabs?\b|\d\s*t$/i.test(pack)) return "Tablet";
  if (/^\d+(?:\.\d+)?\s*ml$/i.test(pack)) return "Injection";
  if (/^\d+(?:\.\d+)?\s*gm$/i.test(pack)) return "Cream";
  return "Tablet";
}

const IMAGE_BY_FORM: Record<string, string> = {
  "Tablet": "tablet",
  "Chewable tablet": "tablet",
  "Capsule": "capsule",
  "Suppository": "capsule",
  "Injection": "injection",
  "Dermal filler": "injection",
  "Cream": "cream",
  "Ointment": "cream",
  "Gel": "cream",
  "Oral paste": "cream",
  "Eye drops": "eye-drops",
  "Eye ointment": "eye-drops",
  "Inhaler": "inhaler",
  "Nebuliser suspension": "inhaler",
  "Nasal spray": "spray",
  "Solution": "solution",
  "Lotion": "solution",
  "Syrup": "solution",
  "Spot-on solution": "solution",
  "Soap": "soap",
  "Device": "device",
  "Oral jelly": "oral-jelly",
  "Oral strip": "oral-jelly"
};

export function imageFor(dosageForm: string, category: string): string {
  if (category === "Veterinary") return "/products/veterinary.svg";
  return `/products/${IMAGE_BY_FORM[dosageForm] ?? "tablet"}.svg`;
}

export function categoryFor(name: string): string {
  return CATEGORY_RULES.find(([, pattern]) => pattern.test(name))?.[0] ?? FALLBACK_CATEGORY;
}

const STRENGTH = /(\d+(?:\.\d+)?)\s*(mg\/\s*\d*\s*ml|mg|mcg|ug|µg|iu(?:\/ml)?|gm|g|%)(\s*w\/[vw])?(?![a-z])/gi;

/** "Tadalafil 20mg+Sildenafil 100 mg" → "20 mg + 100 mg"; "Monobenzone 20% w/v" → "20% w/v". */
export function extractStrength(name: string): string | null {
  // Drop weight bands such as "(Nexguard) 10-25 kg" and bracketed sizes like "(10 ml vial)".
  const cleaned = name.replace(/\([^)]*\b(?:ml|kg|lbs?)\b[^)]*\)/gi, "");
  const parts = [...cleaned.matchAll(STRENGTH)].map(([, amount, unit, suffix]) => {
    const u = unit.toLowerCase().replace(/\s+/g, "").replace(/^ug$|^µg$/, "mcg").replace(/^iu/, "IU");
    return `${amount}${u === "%" ? "%" : ` ${u}`}${suffix ? ` ${suffix.trim().toLowerCase()}` : ""}`;
  });
  const value = parts.join(" + ");
  return value ? value.slice(0, 80) : null;
}

const NON_PRESCRIPTION = /soap|face wash|devices?\b|coenzyme|carnitine|polyethylene glycol/i;

const tidy = (value: unknown) => String(value ?? "").replace(/\s+/g, " ").trim();

export function parseProductList(rows: unknown[][]): { products: ParsedProduct[]; skipped: SkippedRow[] } {
  const products: ParsedProduct[] = [];
  const skipped: SkippedRow[] = [];
  let group = 0;
  let indexInGroup = 0;

  rows.forEach((row, index) => {
    const rowNumber = index + 1;
    if (index === 0) return; // header
    const [serial, rawName, rawPack, rawPrice] = row;
    if (row.every((cell) => tidy(cell) === "")) return;
    const serialNumber = Number(tidy(serial));
    if (tidy(serial) !== "" && Number.isInteger(serialNumber) && serialNumber > 0) {
      group = serialNumber;
      indexInGroup = 0;
    }
    // "100 mg+Paracetamol" → "100 mg + Paracetamol" for combination products.
    const productName = tidy(rawName).replace(/\s*\+\s*/g, " + ");
    if (!productName) {
      skipped.push({ rowNumber, reason: "No product name", values: row });
      return;
    }
    if (!group) {
      skipped.push({ rowNumber, reason: "Row comes before the first serial number", values: row });
      return;
    }
    indexInGroup++;

    const packSize = tidy(rawPack).replace(/\btabs\b/gi, "tabs") || null;
    const priceText = tidy(rawPrice);
    const pricePaise = priceText && !/^n\/?a$/i.test(priceText) ? parseMoneyToPaise(priceText) : null;
    if (priceText && pricePaise === null && !/^n\/?a$/i.test(priceText)) {
      skipped.push({ rowNumber, reason: `Price "${priceText}" is not a number — imported as price on request`, values: row });
    }

    const category = categoryFor(productName);
    const dosageForm = detectDosageForm(productName, packSize ?? "", category);

    products.push({
      rowNumber,
      group,
      sku: `MSP-${String(group).padStart(3, "0")}-${String(indexInGroup).padStart(2, "0")}`,
      productName: productName.slice(0, 220),
      strength: extractStrength(productName),
      dosageForm,
      packSize: packSize?.slice(0, 80) ?? null,
      category,
      imageUrl: imageFor(dosageForm, category),
      prescriptionRequired: !NON_PRESCRIPTION.test(productName),
      unitPrice: pricePaise !== null && pricePaise > 0n ? paiseToDecimal(pricePaise) : null
    });
  });
  return { products, skipped };
}
