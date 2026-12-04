import { expect, test } from "@playwright/test";
import postgres from "postgres";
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
  // Choosing the country also sets the phone code and the city list.
  await page.getByRole("combobox", { name: "Country", exact: true }).selectOption("GB");
  await expect(page.getByLabel("Country code for phone number")).toHaveValue("GB");
  const city = page.getByRole("combobox", { name: /^City/ });
  await city.fill("Manch");
  await page.getByRole("option", { name: /^Manchester/ }).first().click();
  await expect(city).toHaveValue("Manchester");
  // A number that is not valid for the chosen code is rejected with a clear message.
  await page.getByLabel(/^Phone \/ WhatsApp/).fill("98765 43210");
  await page.getByLabel(/^Company/).fill("E2E Pharmacy Ltd");
  await page.getByRole("checkbox", { name: /I agree/ }).check();
  await page.getByRole("button", { name: "Send quote request" }).click();
  await expect(page.getByText("Enter a valid phone number for the selected country code.")).toBeVisible();
  // Choices survive the failed submission (React resets forms after a server action).
  await expect(page.getByRole("combobox", { name: "Country", exact: true })).toHaveValue("GB");
  await expect(page.getByLabel("Country code for phone number")).toHaveValue("GB");
  await expect(city).toHaveValue("Manchester");
  await page.getByLabel(/^Phone \/ WhatsApp/).fill("020 7946 0958");
  await page.getByRole("checkbox", { name: /I agree/ }).check();
  await page.getByRole("button", { name: "Send quote request" }).click();

  await expect(page.getByRole("heading", { name: /we’ve received your request/ })).toBeVisible();
  await expect(page.getByText(/^QR-\d{8}-[A-Z0-9]{8}$/)).toBeVisible();
  // What was saved is exactly what the buyer chose.
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  try {
    const [saved] = await sql`select country, city, phone from quote_requests where email = ${email}`;
    expect(saved).toEqual({ country: "GB", city: "Manchester", phone: "+44 20 7946 0958" });
  } finally {
    await sql.end();
  }
  // The basket is emptied after a successful submission.
  await expect(page.getByRole("link", { name: /Quote request basket, 0 items/ })).toBeVisible();
});

test("the form cannot be submitted without products", async ({ page }) => {
  await page.goto("/request-quote");
  await expect(page.getByText("No medicines added yet.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Send quote request" })).toBeDisabled();
});
