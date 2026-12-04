import { expect, test, type Page } from "@playwright/test";
import { admin, expectAccessible, signIn, signInAsAdmin, unique } from "./helpers";

test.describe.configure({ mode: "serial" });

async function submitRequest(page: Page, name: string) {
  await page.goto("/catalogue?q=Demo+Tablet");
  await page.locator("article").first().getByRole("button", { name: /^Add to quote:/ }).click();
  await expect(page.getByRole("link", { name: /Quote request basket, 1 item/ })).toBeVisible();
  await page.goto("/request-quote");
  // Wait until the basket has loaded from the API, i.e. the page is interactive.
  await expect(page.getByRole("list", { name: "Selected medicines" }).locator("p.font-medium", { hasText: "Demo Tablet" })).toBeVisible();
  await page.getByLabel(/^Full name/).fill(name);
  await page.getByLabel(/^Email/).fill(`${unique()}@example.com`);
  await page.getByLabel(/^Phone/).fill("+91 98765 43210");
  await page.getByLabel(/^City/).fill("Pune");
  await page.getByRole("checkbox", { name: /I agree/ }).check();
  await page.getByRole("button", { name: "Send quote request" }).click();
  const reference = page.getByText(/^QR-\d{8}-[A-Z0-9]{8}$/);
  const rejected = page.getByText("Please check the highlighted fields.");
  await expect(reference.or(rejected)).toBeVisible();
  if (await rejected.isVisible()) {
    const messages = await page.locator("[id$='-error'], [role=alert]").allInnerTexts();
    throw new Error(`Quote request was rejected: ${messages.join(" | ")}`);
  }
  return reference.innerText();
}

test("wrong password shows an error and does not sign in", async ({ page }) => {
  await signIn(page, admin.email, "definitely-not-the-password");
  await expect(page.getByRole("alert").filter({ hasText: "Incorrect email, password or authenticator code." })).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/login$/);
});

test("admin turns a request into a quotation and sends it", async ({ browser }) => {
  const customer = await (await browser.newContext()).newPage();
  const name = `Quote Flow ${unique()}`;
  const reference = await submitRequest(customer, name);
  await customer.close();

  const page = await (await browser.newContext()).newPage();
  await signInAsAdmin(page);
  await expectAccessible(page);

  // Business details must be complete before a quotation can be sent.
  await page.goto("/admin/settings");
  await page.getByLabel(/^Registered legal name/).fill("E2E Test Pharma Pvt Ltd");
  await page.getByLabel(/^Default terms/).fill("Test terms: payment in advance; prices exclude freight.");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Settings saved.")).toBeVisible();

  await page.goto(`/admin/quote-requests?q=${reference}`);
  await page.getByRole("link", { name: reference }).click();
  await expect(page.getByText(name).first()).toBeVisible();
  await expectAccessible(page);

  // Double-clicking "Create quotation" must not create two quotations.
  const create = page.getByRole("button", { name: "Create quotation" });
  await create.dblclick();
  await expect(page).toHaveURL(/\/admin\/quotations\/[0-9a-f-]{36}$/);
  const quotationUrl = page.url();
  await page.goto(`/admin/quotations?q=${reference}`);
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await page.goto(quotationUrl);

  // Edit the draft: price 100, qty 3, GST 12%, discount 50 → 300 − 50 = 250 + 30 GST = $280.00
  const line = page.locator("li").filter({ has: page.getByLabel("Unit price ($)") }).first();
  await line.getByLabel("Quantity").fill("3");
  await line.getByLabel("Unit price ($)").fill("100");
  await line.getByLabel("GST %").fill("12");
  await page.getByLabel(/^Discount/).fill("50");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Draft saved and totals recalculated.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("$280.00").first()).toBeVisible();

  const pdf = await page.request.get(quotationUrl.replace("/admin/quotations/", "/api/documents/quotes/"));
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect((await pdf.body()).subarray(0, 4).toString()).toBe("%PDF");

  await page.getByRole("button", { name: "Mark as sent" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Mark as sent" }).click();
  await expect(page.getByText("Sent", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Save draft" })).toHaveCount(0);
  await page.getByRole("button", { name: "Customer accepted" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Customer accepted" }).click();
  await expect(page.getByText("Accepted", { exact: true }).first()).toBeVisible();

  await page.goto("/admin/audit-log?q=quotation");
  await expect(page.getByText("quotation.status_changed").first()).toBeVisible();
});

test("roles are enforced on the server and deactivation signs a user out immediately", async ({ browser }) => {
  const adminPage = await (await browser.newContext()).newPage();
  await signInAsAdmin(adminPage);

  const salesEmail = `sales-${unique()}@example.com`;
  const salesPassword = "e2e sales password 2026";
  await adminPage.goto("/admin/staff");
  await adminPage.getByRole("button", { name: "Add staff" }).click();
  const dialog = adminPage.getByRole("dialog");
  await dialog.getByLabel(/^Full name/).fill("E2E Sales");
  await dialog.getByLabel(/^Work email/).fill(salesEmail);
  await dialog.getByLabel(/^Temporary password/).fill(salesPassword);
  await dialog.getByLabel(/^Role/).selectOption("sales");
  await dialog.getByRole("button", { name: "Create account" }).click();
  await expect(adminPage.getByRole("cell", { name: new RegExp(salesEmail) })).toBeVisible();

  const salesContext = await browser.newContext();
  const sales = await salesContext.newPage();
  await signIn(sales, salesEmail, salesPassword);
  await expect(sales).toHaveURL(/\/admin$/);

  // Allowed
  expect((await sales.goto("/admin/quote-requests"))?.status()).toBe(200);
  // Forbidden pages return 403, not just hidden links
  for (const path of ["/admin/staff", "/admin/settings", "/admin/audit-log", "/admin/categories", "/admin/catalogue/new"]) {
    const response = await sales.goto(path);
    expect(response?.status(), path).toBe(403);
    await expect(sales.getByRole("heading", { name: "You don’t have access to this page" })).toBeVisible();
  }
  await expect(sales.getByRole("link", { name: "Staff" })).toHaveCount(0);

  // Deactivate → the existing session stops working at once.
  await adminPage.reload();
  const row = adminPage.getByRole("row").filter({ hasText: salesEmail });
  await row.getByRole("button", { name: "Deactivate" }).click();
  await adminPage.getByRole("dialog").getByRole("button", { name: "Deactivate" }).click();
  await expect(row.getByText("Deactivated")).toBeVisible();
  await sales.goto("/admin/quote-requests");
  await expect(sales).toHaveURL(/\/admin\/login$/);
  await salesContext.close();
});

test("admin adds a medicine with a price and publishes it", async ({ page }) => {
  await signInAsAdmin(page);
  const sku = `E2E-${unique().toUpperCase()}`;
  await page.goto("/admin/catalogue/new");
  await page.getByLabel(/^Product name/).fill(`E2E Product ${sku}`);
  await page.getByLabel(/^SKU/).fill(sku);
  await page.getByLabel(/^Status/).selectOption("published");
  await page.getByLabel(/^Unit price/).fill("49.99");
  await page.getByRole("button", { name: "Create medicine" }).click();
  await expect(page.getByText("Enter the GST rate for this price (0 if exempt).").first()).toBeVisible();
  await expect(page.getByLabel(/^SKU/)).toHaveValue(sku);

  await page.getByLabel(/^GST rate/).fill("5");
  await page.getByRole("button", { name: "Create medicine" }).click();
  await expect(page).toHaveURL(/\/admin\/catalogue\/[0-9a-f-]{36}\?created=1$/);

  await page.getByLabel(/^Unit price/).fill("55");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Medicine saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("$49.99")).toBeVisible();
  await expect(page.getByText("$55.00").first()).toBeVisible();

  await page.goto(`/catalogue?q=${sku}`);
  await expect(page.getByRole("link", { name: `E2E Product ${sku}` })).toBeVisible();
});
