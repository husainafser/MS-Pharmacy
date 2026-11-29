export const quotationStatuses = ["draft", "sent", "accepted", "rejected", "expired", "cancelled"] as const;
export type QuotationStatus = (typeof quotationStatuses)[number];

/**
 * draft ──send──▶ sent ──▶ accepted | rejected | expired
 *   └──cancel──▶ cancelled ◀──cancel── sent
 * Only drafts can be edited. A rejected/expired/cancelled quotation is kept as
 * history; staff create a new quotation from the request to revise it.
 */
const transitions: Record<QuotationStatus, readonly QuotationStatus[]> = {
  draft: ["sent", "cancelled"],
  sent: ["accepted", "rejected", "expired", "cancelled"],
  accepted: [],
  rejected: [],
  expired: [],
  cancelled: []
};

export function canTransitionQuotation(from: QuotationStatus, to: QuotationStatus) {
  return transitions[from].includes(to);
}

export function nextQuotationStatuses(from: QuotationStatus): readonly QuotationStatus[] {
  return transitions[from];
}

export const ACTIVE_QUOTATION_STATUSES: readonly QuotationStatus[] = ["draft", "sent", "accepted"];

export const transitionLabels: Record<QuotationStatus, string> = {
  draft: "Back to draft",
  sent: "Mark as sent",
  accepted: "Customer accepted",
  rejected: "Customer rejected",
  expired: "Mark expired",
  cancelled: "Cancel quotation"
};
