import { describe, expect, it } from "vitest";
import { categoryFor, detectDosageForm, extractStrength, parseProductList } from "../../scripts/data/product-list";

const header = ["Sr no", "Product Name", "Pack size", "Prices  $"];

describe("parseProductList", () => {
  it("groups rows under their serial number and builds stable SKUs", () => {
    const { products, skipped } = parseProductList([
      header,
      [1, "Monobenzone 20% w/v", "15 gm", 4.5],
      ["", "Monobenzone 40% w/v", "15 gm", 8],
      ["", "", "", ""],
      [2, "Ivermectine 3 mg", "100 TAbs", 8],
      ["", "", "10 ml", 22],
      ["", "Ivermectine 6 mg", "100 TAbs", "NA"]
    ]);
    expect(products.map((p) => p.sku)).toEqual(["MSP-001-01", "MSP-001-02", "MSP-002-01", "MSP-002-02"]);
    expect(products[0]).toMatchObject({ productName: "Monobenzone 20% w/v", strength: "20% w/v", dosageForm: "Cream", unitPrice: "4.50", imageUrl: "/products/cream.svg" });
    expect(products[2]).toMatchObject({ packSize: "100 tabs", dosageForm: "Tablet", unitPrice: "8.00", category: "Antiparasitic & Antimalarial" });
    expect(products[3].unitPrice).toBeNull();
    expect(parseProductList([header, [1, "Tadalafil 20mg+Sildenafil 100 mg", "100 Tabs", 25]]).products[0].productName).toBe("Tadalafil 20mg + Sildenafil 100 mg");
    expect(skipped).toEqual([{ rowNumber: 6, reason: "No product name", values: ["", "", "10 ml", 22] }]);
  });
});

describe("classification", () => {
  it.each([
    ["Testosterone cypionate 250 mg/ml (10 ml vial)", "10 ml", "Injection"],
    ["Latanoprost Eye drop 0.005%", "2.5 ml", "Eye drops"],
    ["Tretinoin gel 0.1%  (A-ret)", "20 gm", "Gel"],
    ["Budesonide  160 ug + Formeterol 4.5 ug", "", "Inhaler"],
    ["Enoxaparin 40 mg", "100 tabs", "Injection"],
    ["Clindamycin capsule 300 mg", "10 ml", "Capsule"],
    ["Glutathione Soap/Face Wash", "", "Soap"]
  ])("%s → %s", (name, pack, form) => {
    expect(detectDosageForm(name, pack, categoryFor(name))).toBe(form);
  });

  it("puts veterinary brands in the veterinary category", () => {
    expect(categoryFor("Simparica Trio 20-40 kg")).toBe("Veterinary");
    expect(categoryFor("Afoxolaner chweable tablet 68 mg (Nexguard) 10-25 kg")).toBe("Veterinary");
  });

  it("extracts single and combination strengths, ignoring pack sizes in brackets", () => {
    expect(extractStrength("Tadalafil 20mg+Sildenafil 100 mg")).toBe("20 mg + 100 mg");
    expect(extractStrength("Testosterone cypionate 250 mg/ml (10 ml vial)")).toBe("250 mg/ml");
    expect(extractStrength("Liothyronine 25 ug")).toBe("25 mcg");
    expect(extractStrength("Fenbendazole 222")).toBeNull();
  });
});
