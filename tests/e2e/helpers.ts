import fs from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import postgres from "postgres";

if (fs.existsSync(".env")) process.loadEnvFile(".env");

export const admin = {
  email: process.env.E2E_ADMIN_EMAIL ?? process.env.SEED_ADMIN_EMAIL ?? "",
  password: process.env.E2E_ADMIN_PASSWORD ?? process.env.SEED_ADMIN_PASSWORD ?? ""
};

export async function signIn(page: Page, email: string, password: string) {
  await page.goto("/admin/login");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password", { exact: false }).first().fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/**
 * The suite signs in more often than the real login rate limit allows, so the counters are
 * cleared first. Only ever runs against the local/CI test database (see global-setup).
 */
async function resetLoginRateLimit() {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  try {
    await sql`DELETE FROM rate_limits WHERE key LIKE 'staff-login%'`;
  } finally {
    await sql.end();
  }
}

export async function signInAsAdmin(page: Page) {
  expect(admin.email, "Set E2E_ADMIN_EMAIL/E2E_ADMIN_PASSWORD or SEED_ADMIN_* in .env").toBeTruthy();
  await resetLoginRateLimit();
  await signIn(page, admin.email, admin.password);
  await expect(page).toHaveURL(/\/admin$/);
}

/** Fails on any WCAG 2.0/2.1/2.2 A or AA violation. */
export async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  const summary = results.violations.map((v) => `${v.id} (${v.impact}): ${v.help} — ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(", ")}`);
  expect(summary, summary.join("\n")).toEqual([]);
}

export async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

export const unique = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
