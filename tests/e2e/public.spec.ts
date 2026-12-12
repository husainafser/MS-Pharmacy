import { expect, test } from "@playwright/test";
import { expectAccessible, expectNoHorizontalScroll } from "./helpers";

test.describe("public site", () => {
  for (const path of ["/", "/catalogue", "/request-quote", "/about", "/contact", "/legal/privacy"]) {
    test(`${path} renders, is accessible and fits the screen`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(page.locator("h1")).toBeVisible();
      await expectNoHorizontalScroll(page);
      await expectAccessible(page);
    });
  }

  test("catalogue search, filters and product page", async ({ page }) => {
    await page.goto("/catalogue");
    // Results update as you type — no button to press.
    await page.getByRole("searchbox", { name: "Search medicines" }).fill("Capsule");
    await expect(page).toHaveURL(/q=Capsule/);
    await expect(page.getByText(/products? matching “Capsule”/)).toBeVisible();
    const first = page.locator("article h2 a").first();
    const name = await first.innerText();
    expect(name.toLowerCase()).toContain("capsule"); // search is case-insensitive
    await first.click();
    await expect(page.locator("h1")).toHaveText(name);
    await expectAccessible(page);
  });

  test("category and prescription filters apply immediately and keep the search", async ({ page }) => {
    await page.goto("/catalogue?q=capsule");
    const chips = page.getByRole("navigation", { name: "Categories" }).getByRole("link");
    const second = chips.nth(1);
    const label = (await second.innerText()).replace(/\s*\(\d+\)$/, "");
    await second.click();
    await expect(page).toHaveURL(/category=/);
    await expect(page).toHaveURL(/q=capsule/);
    await expect(second).toHaveAttribute("aria-current", "page");
    await expect(page.getByText(`in ${label}`)).toBeVisible();
    await page.getByLabel("Prescription status").selectOption("yes");
    await expect(page).toHaveURL(/rx=yes/);
    await expect(page.getByRole("searchbox", { name: "Search medicines" })).toHaveValue("capsule");
  });

  test("search with no results shows a helpful empty state", async ({ page }) => {
    await page.goto("/catalogue?q=zzzz-no-such-product");
    await expect(page.getByRole("heading", { name: "No products found" })).toBeVisible();
  });

  test("unknown pages return a custom 404", async ({ page }) => {
    const response = await page.goto("/catalogue/does-not-exist");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "We couldn’t find that page" })).toBeVisible();
  });

  test("admin pages redirect anonymous visitors to sign in", async ({ page }) => {
    await page.goto("/admin/quote-requests");
    await expect(page).toHaveURL(/\/admin\/login$/);
  });
});
