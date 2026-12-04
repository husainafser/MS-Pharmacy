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
    await page.getByRole("searchbox", { name: "Search medicines" }).fill("Capsule");
    await page.getByRole("button", { name: "Search" }).click();
    await expect(page).toHaveURL(/q=Capsule/);
    await expect(page.getByText(/products? matching “Capsule”/)).toBeVisible();
    const first = page.locator("article h2 a").first();
    const name = await first.innerText();
    expect(name.toLowerCase()).toContain("capsule"); // search is case-insensitive
    await first.click();
    await expect(page.locator("h1")).toHaveText(name);
    await expectAccessible(page);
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
