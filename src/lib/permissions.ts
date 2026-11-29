/** Role → permission matrix. Pure module so it can be unit-tested and used anywhere. */

export const staffRoles = ["super_admin", "sales", "catalogue_manager"] as const;
export type StaffRole = (typeof staffRoles)[number];

export const permissions = [
  "view_quotes", // quote requests, quotations, customers (contains personal data)
  "manage_quotes", // create/edit/send quotations, change request status
  "view_catalogue", // admin catalogue list incl. drafts and price history
  "manage_catalogue", // medicines, prices, categories, imports
  "manage_staff",
  "manage_settings",
  "view_audit"
] as const;
export type Permission = (typeof permissions)[number];

const matrix: Record<StaffRole, readonly Permission[]> = {
  super_admin: permissions,
  sales: ["view_quotes", "manage_quotes", "view_catalogue"],
  catalogue_manager: ["view_catalogue", "manage_catalogue"]
};

export function can(role: StaffRole, permission: Permission): boolean {
  return matrix[role]?.includes(permission) ?? false;
}

export const roleLabels: Record<StaffRole, string> = {
  super_admin: "Super admin",
  sales: "Sales",
  catalogue_manager: "Catalogue manager"
};

export const roleDescriptions: Record<StaffRole, string> = {
  super_admin: "Everything, including staff accounts, business settings and the audit log.",
  sales: "Quote requests, quotations and customers. Read-only catalogue.",
  catalogue_manager: "Medicines, prices, categories and imports. No customer data."
};
