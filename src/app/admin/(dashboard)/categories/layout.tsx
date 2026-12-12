import { requirePermission } from "@/lib/authorization";

/**
 * Checks access before this section's loading screen starts streaming, so staff without
 * permission get a real 403 response (the page also checks, as a second line of defence).
 */
export default async function Layout({ children }: { children: React.ReactNode }) {
  await requirePermission("manage_catalogue");
  return children;
}
