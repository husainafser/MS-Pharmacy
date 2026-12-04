import "server-only";

import { Document, Page, Path, Rect, StyleSheet, Svg, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { countryName } from "@/lib/countries";
import { formatDate } from "@/lib/format";
import { calculateQuoteTotals, parseMoneyToPaise, parseRateToBasisPoints, paiseToDecimal } from "@/lib/money";
import type { QuotationDetail } from "@/features/quotations/queries";

// Amounts are printed with the ISO code ("USD 1,234.50"): built-in Helvetica has no ₹ glyph,
// and older quotations may still be in INR.
const grouping = {
  USD: new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  INR: new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
};
function amountFormatter(currency: string) {
  const format = currency === "INR" ? grouping.INR : grouping.USD;
  const amount = (paise: bigint) => `${currency} ${format.format(Number(paiseToDecimal(paise)))}`;
  return { amount, amountOf: (decimal: string) => amount(parseMoneyToPaise(decimal) ?? 0n) };
}

const styles = StyleSheet.create({
  page: { padding: 36, paddingBottom: 52, fontSize: 9.5, fontFamily: "Helvetica", color: "#0f172a" },
  watermark: { position: "absolute", top: 330, left: 90, fontSize: 64, color: "#e2e8f0", transform: "rotate(-30deg)", fontFamily: "Helvetica-Bold" },
  header: { flexDirection: "row", justifyContent: "space-between", marginBottom: 16, borderBottomWidth: 2, borderBottomColor: "#0f766e", paddingBottom: 10 },
  brand: { fontSize: 15, fontFamily: "Helvetica-Bold" },
  muted: { color: "#475569", marginTop: 2 },
  title: { fontSize: 16, fontFamily: "Helvetica-Bold", marginBottom: 10 },
  grid: { flexDirection: "row", justifyContent: "space-between", marginBottom: 14 },
  box: { width: "48%" },
  label: { fontFamily: "Helvetica-Bold", marginBottom: 3 },
  th: { flexDirection: "row", backgroundColor: "#0f172a", color: "#ffffff", paddingVertical: 5, paddingHorizontal: 4, fontFamily: "Helvetica-Bold" },
  tr: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: "#e2e8f0", paddingVertical: 5, paddingHorizontal: 4 },
  cName: { width: "40%" },
  cQty: { width: "10%", textAlign: "right" },
  cNum: { width: "18%", textAlign: "right" },
  cGst: { width: "14%", textAlign: "right" },
  totals: { marginTop: 10, alignItems: "flex-end" },
  totalLine: { flexDirection: "row", width: 240, justifyContent: "space-between", marginBottom: 3 },
  grand: { fontFamily: "Helvetica-Bold", fontSize: 11, color: "#0f766e", borderTopWidth: 1, borderTopColor: "#cbd5e1", paddingTop: 4 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  signature: { marginTop: 28, width: 200, alignSelf: "flex-end", alignItems: "center" },
  signatureLine: { borderTopWidth: 1, borderTopColor: "#94a3b8", width: "100%", marginBottom: 4 },
  pageFooter: { position: "absolute", bottom: 20, left: 36, right: 36, flexDirection: "row", justifyContent: "space-between", fontSize: 7.5, color: "#94a3b8" },
  terms: { marginTop: 16, paddingTop: 8, borderTopWidth: 1, borderTopColor: "#cbd5e1", fontSize: 8, lineHeight: 1.45, color: "#475569" }
});

function QuotationPdf({ detail }: { detail: QuotationDetail }) {
  const { quotation, request, items, settings } = detail;
  const { amount, amountOf } = amountFormatter(quotation.currency);
  const totals = calculateQuoteTotals(
    items.map((item) => ({ quantity: item.quantity, unitPricePaise: parseMoneyToPaise(item.unitPrice) ?? 0n, gstRateBasisPoints: parseRateToBasisPoints(item.gstRate) ?? 0 })),
    parseMoneyToPaise(quotation.discount) ?? 0n
  );
  const isDraft = quotation.status === "draft";
  const address = [request.address, request.city, request.postalCode, countryName(request.country)].filter(Boolean).join(", ");
  return (
    <Document title={quotation.quoteNumber} author={settings?.displayName ?? "MS Pharma Impex"}>
      <Page size="A4" style={styles.page}>
        {isDraft ? <Text style={styles.watermark} fixed>DRAFT</Text> : null}
        <View style={styles.header}>
          <View style={{ maxWidth: "60%" }}>
            <View style={styles.brandRow}>
              {/* Same mark as the website logo. */}
              <Svg viewBox="0 0 64 64" style={{ width: 22, height: 22 }}>
                <Rect x="0" y="0" width="64" height="64" rx="14" ry="14" fill="#0f766e" />
                <Path d="M32 17v30M17 32h30" stroke="#ffffff" strokeWidth={6.5} strokeLinecap="round" />
              </Svg>
              <Text style={styles.brand}>{settings?.displayName ?? "MS Pharma Impex"}</Text>
            </View>
            <Text style={styles.muted}>{settings?.legalName ?? ""}</Text>
            {settings?.legalAddress ? <Text style={styles.muted}>{settings.legalAddress}</Text> : null}
            <Text style={styles.muted}>{[settings?.gstin ? `GSTIN ${settings.gstin}` : null, settings?.drugLicenceNumbers ? `DL ${settings.drugLicenceNumbers}` : null].filter(Boolean).join(" · ")}</Text>
            <Text style={styles.muted}>{[settings?.email, settings?.phone].filter(Boolean).join(" · ")}</Text>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 11 }}>{quotation.quoteNumber}</Text>
            <Text style={styles.muted}>Request {request.reference}</Text>
            <Text style={styles.muted}>Date: {formatDate(quotation.sentAt ?? quotation.createdAt)}</Text>
            <Text style={styles.muted}>Valid until: {formatDate(quotation.validUntil)}</Text>
          </View>
        </View>
        <Text style={styles.title}>{isDraft ? "Draft quotation — not valid for acceptance" : "Quotation"}</Text>
        <View style={styles.grid}>
          <View style={styles.box}>
            <Text style={styles.label}>Prepared for</Text>
            <Text>{request.companyName ?? request.fullName}</Text>
            {request.companyName ? <Text>{request.fullName}</Text> : null}
            <Text>{request.email}</Text>
            <Text>{request.phone}</Text>
            {request.taxId ? <Text>Tax ID {request.taxId}</Text> : null}
          </View>
          <View style={styles.box}>
            <Text style={styles.label}>Delivery location</Text>
            <Text>{address}</Text>
          </View>
        </View>
        <View style={styles.th}>
          <Text style={styles.cName}>Item</Text>
          <Text style={styles.cQty}>Qty</Text>
          <Text style={styles.cNum}>Unit price</Text>
          <Text style={styles.cGst}>GST</Text>
          <Text style={styles.cNum}>Amount</Text>
        </View>
        {items.map((item, index) => (
          <View style={styles.tr} key={item.id} wrap={false}>
            <Text style={styles.cName}>{item.productNameSnapshot}{item.strengthSnapshot ? ` ${item.strengthSnapshot}` : ""}{item.packSizeSnapshot ? `\nPack: ${item.packSizeSnapshot}` : ""}{item.skuSnapshot ? `\nSKU ${item.skuSnapshot}` : ""}</Text>
            <Text style={styles.cQty}>{item.quantity.toLocaleString("en-US")}</Text>
            <Text style={styles.cNum}>{amountOf(item.unitPrice)}</Text>
            <Text style={styles.cGst}>{item.gstRate}%</Text>
            <Text style={styles.cNum}>{amount(totals.lines[index].lineSubtotalPaise)}</Text>
          </View>
        ))}
        <View style={styles.totals}>
          <View style={styles.totalLine}><Text>Subtotal</Text><Text>{amount(totals.subtotalPaise)}</Text></View>
          {totals.discountPaise > 0n ? <View style={styles.totalLine}><Text>Discount</Text><Text>- {amount(totals.discountPaise)}</Text></View> : null}
          <View style={styles.totalLine}><Text>Taxable value</Text><Text>{amount(totals.taxablePaise)}</Text></View>
          <View style={styles.totalLine}><Text>GST</Text><Text>{amount(totals.taxPaise)}</Text></View>
          <View style={[styles.totalLine, styles.grand]}><Text>Total</Text><Text>{amount(totals.grandTotalPaise)}</Text></View>
        </View>
        <Text style={styles.terms}>
          {quotation.termsSnapshot}
          {"\n\n"}This is a commercial quotation, not a tax invoice. Supply of prescription medicines is subject to the buyer holding the applicable licences.
        </Text>
        <View style={styles.signature} wrap={false}>
          <Text style={{ marginBottom: 30, fontSize: 8.5, color: "#475569" }}>For {settings?.legalName ?? settings?.displayName ?? "MS Pharma Impex"}</Text>
          <View style={styles.signatureLine} />
          <Text style={{ fontSize: 8.5 }}>{settings?.authorizedSignatory ?? "Authorised signatory"}</Text>
        </View>
        <View style={styles.pageFooter} fixed>
          <Text>{quotation.quoteNumber}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

export async function renderQuotationPdf(detail: QuotationDetail) {
  return renderToBuffer(<QuotationPdf detail={detail} />);
}
