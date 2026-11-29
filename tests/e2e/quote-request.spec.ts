import { expect, test } from "@playwright/test";
import { expectAccessible, unique } from "./helpers";

test("customer adds products and submits a quote request", async ({ page }) => {
  await page.goto("/catalogue");
  const cards = page.locator("article");
  await cards.nth(0).getByRole("button", { name: /^Add to quote:/ }).click();
  await cards.nth(1).getByRole("button", { name: /^Add to quote:/ }).click();
  await expect(page.getByRole("link", { name: /Quote request basket, 2 items/ })).toBeVisible();

  await page.getByRole("link", { name: /Review quote request \(2\)/ }).click();
  await expect(page).toHaveURL(/\/request-quote$/);
  const selected = page.getByRole("list", { name: "Selected medicines" }).locator("li");
  await expect(selected).toHaveCount(2);

  // Add a third product via search, then change a quantity.
  await page.getByLabel("Search products to add").fill("Demo Capsule");
  await page.getByRole("list", { name: "Search results" }).getByRole("button", { name: "Add", exact: true }).first().click();
  await expect(selected).toHaveCount(3);
  await selected.first().getByRole("button", { name: /Increase quantity/ }).click();
  await expect(selected.first().getByRole("textbox")).toHaveValue("2");

  // Submit with missing details: errors are shown and typed values are kept.
  await page.getByLabel(/^Full name/).fill("E2E Buyer");
  await page.getByRole("button", { name: "Send quote request" }).click();
  await expect(page.getByText("Enter a valid email address.")).toBeVisible();
  await expect(page.getByLabel(/^Full name/)).toHaveValue("E2E Buyer");
  await expect(page.getByLabel(/^Email/)).toHaveAttribute("aria-invalid", "true");
  await expectAccessible(page);

  const email = `buyer-${unique()}@example.com`;
  await page.getByLabel(/^Email/).fill(email);
  await page.getByLabel(/^Phone/).fill("+44 20 7946 0958");
  await page.getByLabel(/^Country/).selectOption("GB");
  await page.getByLabel(/^City/).fill("London");
  await page.getByLabel(/^Company/).fill("E2E Pharmacy Ltd");
  await page.getByRole("checkbox", { name: /I agree/ }).check();
  await page.getByRole("button", { name: "Send quote request" }).click();

  await expect(page.getByRole("heading", { name: /we’ve received your request/ })).toBeVisible();
  await expect(page.getByText(/^QR-\d{8}-[A-Z0-9]{8}$/)).toBeVisible();
  // The basket is emptied after a successful submission.
  await expect(page.getByRole("link", { name: /Quote request basket, 0 items/ })).toBeVisible();
});

test("the form cannot be submitted without products", async ({ page }) => {
  await page.goto("/request-quote");
  await expect(page.getByText("No medicines added yet.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Send quote request" })).toBeDisabled();
});
