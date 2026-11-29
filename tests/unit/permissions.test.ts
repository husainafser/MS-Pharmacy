import { describe, expect, it } from "vitest";
import { can, permissions, staffRoles, type Permission, type StaffRole } from "@/lib/permissions";
import { canTransitionQuotation, nextQuotationStatuses, quotationStatuses } from "@/features/quotations/status";

describe("role permissions", () => {
  const expected: Record<StaffRole, Permission[]> = {
    super_admin: [...permissions],
    sales: ["view_quotes", "manage_quotes", "view_catalogue"],
    catalogue_manager: ["view_catalogue", "manage_catalogue"]
  };

  for (const role of staffRoles) {
    for (const permission of permissions) {
      const allowed = expected[role].includes(permission);
      it(`${role} ${allowed ? "can" : "cannot"} ${permission}`, () => {
        expect(can(role, permission)).toBe(allowed);
      });
    }
  }

  it("catalogue managers never see customer data", () => {
    expect(can("catalogue_manager", "view_quotes")).toBe(false);
  });

  it("only super admins manage staff, settings and the audit log", () => {
    for (const permission of ["manage_staff", "manage_settings", "view_audit"] as const) {
      expect(staffRoles.filter((role) => can(role, permission))).toEqual(["super_admin"]);
    }
  });

  it("denies unknown roles", () => {
    expect(can("intruder" as StaffRole, "view_quotes")).toBe(false);
  });
});

describe("quotation status machine", () => {
  it("only drafts can be sent", () => {
    for (const from of quotationStatuses) expect(canTransitionQuotation(from, "sent")).toBe(from === "draft");
  });

  it("final states are final", () => {
    for (const from of ["accepted", "rejected", "expired", "cancelled"] as const) expect(nextQuotationStatuses(from)).toEqual([]);
  });

  it("a sent quotation can be accepted, rejected, expired or cancelled but not returned to draft", () => {
    expect([...nextQuotationStatuses("sent")].sort()).toEqual(["accepted", "cancelled", "expired", "rejected"]);
    expect(canTransitionQuotation("sent", "draft")).toBe(false);
  });

  it("a draft cannot be accepted without being sent", () => {
    expect(canTransitionQuotation("draft", "accepted")).toBe(false);
  });
});
