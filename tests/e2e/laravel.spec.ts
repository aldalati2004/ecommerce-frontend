import { execFileSync } from "node:child_process";
import path from "node:path";
import { readFileSync } from "node:fs";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const apiBase = process.env.E2E_BACKEND_URL!;
const password = "FrontendFixture-32!";
const email = (name: string) => name + "@frontend-fixture.test";
const scope = { "X-Store": "default", "X-Branch": "main", "X-Currency": "USD", "X-Locale": "en" };
const shop = "/shop/default";
const branch = "?branch=main&currency=USD";

let fixture: Record<string, number>;
function setup<T>(...args: string[]): T {
  const php = process.env.E2E_PHP_BIN ?? "php";
  const result = execFileSync(php, [path.resolve("tests/fixtures/laravel.php"), ...args], {
    encoding: "utf8", env: process.env, timeout: 30_000, stdio: ["ignore", "pipe", "pipe"],
  });
  return JSON.parse(result);
}
test.beforeAll(() => { fixture = setup("seed"); });
test.beforeEach(async ({ context, baseURL }) => {
  await context.addCookies([{ name: "ecommerce-shop-locale", value: "en", url: baseURL! }]);
});

async function login(page: Page, name: string, secret = password, next = "") {
  await page.goto("/login" + next);
  await page.getByLabel("Email address", { exact: true }).fill(email(name));
  await page.locator('input[name="password"]').fill(secret);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

async function token(request: APIRequestContext, name: string) {
  const response = await request.post(apiBase + "/login", { data: { email: email(name), password, audience: "workspace" } });
  expect(response.status()).toBe(200);
  const payload = await response.json();
  expect(typeof payload.Token).toBe("string");
  return payload.Token as string;
}

function scoped(auth: string, branchName = "main") {
  return { ...scope, "X-Branch": branchName, Authorization: "Bearer " + auth, Accept: "application/json" };
}

async function apiOrder(request: APIRequestContext, buyer: string, method: number) {
  const headers = scoped(buyer);
  const cart = await request.get(apiBase + "/Cartuser", { headers });
  expect(cart.status()).toBe(200);
  if ((await cart.json()).data.total_quantity > 0) expect((await request.delete(apiBase + "/Cartuser", { headers })).status()).toBe(200);
  const added = await request.post(apiBase + "/Cartuser", { headers, data: { product_variant_id: fixture.variant, quantity: 2 } });
  expect([200, 201]).toContain(added.status());
  const quote = await request.get(apiBase + "/checkout/quote?shipping_method_id=" + fixture.shipping, { headers });
  expect(quote.status()).toBe(200);
  const { total, currency_code } = await quote.json();
  const order = await request.post(apiBase + "/saleOrder", { headers, data: {
    address_id: fixture.address, shipping_method_id: fixture.shipping, payment_method_id: method, expected_total: total, expected_currency: currency_code,
  } });
  expect(order.status()).toBe(200);
  const orderId = (await order.json()).order.id as number;
  const details = await request.get(apiBase + "/my-orders/" + orderId, { headers });
  expect(details.status()).toBe(200);
  return { orderId, paymentId: (await details.json()).payment.id as number, total: String(total) };
}

test("real login, profile, address, cart, quote, cancellation and logout", async ({ page, context, request }, info) => {
  // Fixture-only API clients must not consume the login rate limit exercised by the browser.
  const buyer = setup<string>("token", email("customer"));
  const headers = scoped(buyer);
  const priorCart = await request.get(apiBase + "/Cartuser", { headers });
  if ((await priorCart.json()).data.total_quantity > 0) await request.delete(apiBase + "/Cartuser", { headers });

  await page.goto(shop + branch);
  await expect(page.getByText("Fixture Desk Lamp", { exact: true }).first()).toBeVisible();
  await login(page, "customer", password, "?continue=" + encodeURIComponent(shop + "/account" + branch + "&view=profile"));
  await expect(page).toHaveURL(/\/shop\/default\/account/);
  await expect(page.getByRole("heading", { name: "Personal information" })).toBeVisible();
  const profile = page.locator("form").filter({ has: page.locator('input[name="f_name"]') });
  await profile.locator('input[name="f_name"]').fill("Fixture Updated");
  await profile.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name: /Fixture Updated/ })).toBeVisible();
  await page.reload();
  await expect(page.locator(".customer-menu-greeting").first()).toContainText("Fixture Updated");
  await expect(profile.locator('input[name="f_name"]')).toHaveValue("Fixture Updated");
  await page.screenshot({ path: info.outputPath("customer-profile.png") });
  const customerCookie = (await context.cookies()).find((cookie) => cookie.name === "shop_customer");
  expect(customerCookie?.httpOnly).toBe(true);
  expect(await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)].some((key) => /token|session/i.test(key)))).toBe(false);

  await page.goto(shop + "/account" + branch + "&view=addresses");
  await page.getByText("Add an address", { exact: true }).click();
  const address = page.locator("details.account-add-address form");
  for (const [key, value] of Object.entries({ address_line: "Fixture New Address", city: "Damascus", country: "Syria", postal_code: "5678" })) {
    await address.locator(`[name="${key}"]`).fill(value);
  }
  await address.getByRole("button", { name: "Save address" }).click();
  const saved = page.locator(".account-address-list li").filter({ hasText: "Fixture New Address" });
  await expect(saved).toBeVisible();
  await saved.locator("summary").click();
  await saved.locator('input[name="address_line"]').fill("Fixture Edited Address");
  await saved.getByRole("button", { name: "Save address" }).click();
  const edited = page.locator(".account-address-list li").filter({ hasText: "Fixture Edited Address" });
  await expect(edited).toBeVisible();
  await page.reload();
  await expect(edited).toBeVisible();
  await edited.getByRole("button", { name: "Delete address", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete address", exact: true }).click();
  await expect(edited).toHaveCount(0);

  await page.goto(shop + "/products/" + fixture.product + branch);
  await page.getByRole("complementary", { name: "Purchase options" }).getByRole("button", { name: "Add to cart", exact: true }).first().click();
  await expect(page.getByRole("status").filter({ hasText: "Added to cart" })).toBeVisible();
  await expect(page.locator(".cart-count:visible")).toHaveText("1");
  await page.getByRole("link", { name: "View cart", exact: true }).click();
  await expect(page).toHaveURL(/\/cart/);
  await page.getByRole("button", { name: "Increase quantity" }).click();
  await expect(page.locator('.cart-item-controls input[name="quantity"]:visible')).toHaveValue("2");
  await expect(page.locator(".cart-total:visible")).toContainText("25.00");
  await expect(page.locator(".cart-count:visible")).toHaveText("2");
  await page.reload();
  await expect(page.locator('.cart-item-controls input[name="quantity"]:visible')).toHaveValue("2");
  await page.getByRole("button", { name: "Increase quantity" }).evaluate(button => {
    for (let i = 0; i < 3; i++) (button as HTMLButtonElement).click();
  });
  await expect(page.locator(".cart-count:visible")).toHaveText("5");
  await page.getByRole("button", { name: "Decrease quantity" }).click();
  await expect(page.locator(".cart-total:visible")).toContainText("50.00");
  await page.locator('.cart-item-controls input[name="quantity"]:visible').fill("1");
  await expect(page.locator(".cart-total:visible")).toContainText("12.50");
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.locator(".cart-line:visible")).toHaveCount(0);
  await page.goto(shop + "/products/" + fixture.product + branch);
  await page.getByRole("complementary", { name: "Purchase options" }).getByRole("button", { name: "Add to cart", exact: true }).first().click();
  await expect(page.getByRole("status").filter({ hasText: "Added to cart" })).toBeVisible();
  await expect(page.locator(".cart-count:visible")).toHaveText("1");
  await page.getByRole("link", { name: "View cart", exact: true }).click();
  await expect(page).toHaveURL(/\/cart/);
  await page.getByRole("button", { name: "Clear cart" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  await expect(page.locator(".cart-count:visible")).toHaveText("1");
  await page.getByRole("button", { name: "Clear cart" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Clear cart" }).click();
  await expect(page.locator(".cart-count:visible")).toHaveText("0");
  await expect(page.locator(".cart-line:visible")).toHaveCount(0);
  expect([200, 201]).toContain((await request.post(apiBase + "/Cartuser", { headers, data: { product_variant_id: fixture.variant, quantity: 2 } })).status());
  await page.goto(shop + "/checkout" + branch + "&payment=" + fixture.cash);
  await page.getByRole("button", { name: "Calculate total" }).click();
  await expect(page.locator("[data-checkout-total]")).toContainText("30.00");
  await page.screenshot({ path: info.outputPath("reviewed-checkout.png") });
  await page.getByRole("button", { name: "Place order" }).click();
  await expect(page).toHaveURL(/\/orders\/\d+/);
  await expect(page.locator("[data-payment-status]")).toBeVisible();
  await page.getByRole("button", { name: "Cancel order", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel order", exact: true }).click();
  await expect(page.locator("[data-payment-status]")).toContainText(/cancel/i);
  await page.goto(shop + "/account" + branch + "&view=notifications");
  await expect(page.locator("[data-unread-count]")).toBeVisible();
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(page.locator("[data-unread-count]")).toHaveAttribute("data-unread-count", "0");

  await page.locator(".customer-menu-trigger").click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect.poll(async () => (await context.cookies()).some((cookie) => cookie.name === "shop_customer")).toBe(false);
  // The cookie clears before the sign-out redirect finishes. Wait for the
  // storefront before checking protected navigation in the same tab.
  await page.waitForURL(url => url.pathname === shop && url.searchParams.get("branch") === "main");
  await page.goto(shop + "/checkout" + branch);
  await expect(page).toHaveURL(/\/login/);
});

test("real 401 cleans expired, revoked and legacy cookies by path without authorizing a 403", async ({ page, context, baseURL, request }) => {
  for (const kind of ["expired", "legacy"]) {
    const customer = setup<string>("token", email("customer"), kind);
    await context.addCookies([{ name: "shop_customer", value: customer, domain: "127.0.0.1", path: "/", httpOnly: true }]);
    await page.goto(shop + "/account" + branch);
    await expect(page).toHaveURL(/\/login\?[^#]*expired=1/);
    expect((await context.cookies()).some(({ name }) => name === "shop_customer")).toBe(false);
  }
  const owner = setup<string>("token", email("owner"), "expired");
  const customer = await token(request, "customer");
  await context.addCookies([
    { name: "store_owner_session", value: owner, domain: "127.0.0.1", path: "/panel/owner", httpOnly: true },
    { name: "shop_customer", value: customer, domain: "127.0.0.1", path: "/", httpOnly: true },
  ]);
  await page.goto("/panel/owner");
  await expect(page).toHaveURL(/\/login\?expired=1/);
  expect((await context.cookies(baseURL + "/panel/owner")).some(({ name }) => name === "store_owner_session")).toBe(false);
  expect((await context.cookies()).some(({ name }) => name === "shop_customer")).toBe(true);
  await page.goto("/panel/owner");
  await expect(page).toHaveURL(/denied=1/);
  expect((await context.cookies()).some(({ name }) => name === "shop_customer")).toBe(true);
  expect((await request.post(apiBase + "/logout", { headers: scoped(customer) })).status()).toBe(200);
  await page.goto(shop + "/account" + branch);
  await expect(page).toHaveURL(/expired=1/);
});

test("real role routing and existing store and branch scope", async ({ page, context, request }) => {
  const expected = { owner: "/panel/owner", manager: "/panel", branch: "/panel/staff", cashier: "/panel/staff", accountant: "/panel/staff" };
  for (const [role, target] of Object.entries(expected)) {
    await login(page, role);
    await expect(page).toHaveURL(new RegExp(target + "(?:\\?|$)"));
    await expect(page.locator("main").first()).toBeVisible();
  }
  const manager = await token(request, "manager");
  const branchManager = await token(request, "branch");
  const accountant = await token(request, "accountant");
  expect((await request.get(apiBase + "/saleOrder", { headers: { ...scoped(manager), "X-Store": "fixture-other" } })).status()).toBe(403);
  expect((await request.get(apiBase + "/saleOrder", { headers: scoped(branchManager, "west") })).status()).toBe(403);
  const accountantOrders = await request.get(apiBase + "/saleOrder", { headers: scoped(accountant) });
  expect(accountantOrders.status()).toBe(403);
  await login(page, "cashier");
  await expect(page).toHaveURL(/\/panel\/staff/);
  const owner = await token(request, "owner");
  const assign = (branchId: number) => request.put(apiBase + "/admin/stores/" + fixture.store + "/staff/" + fixture.cashier, {
    headers: scoped(owner), data: { branch_id: branchId, role: "store_staff" },
  });
  expect((await assign(fixture.west)).status()).toBe(200);
  await page.goto("/panel/staff");
  await expect(page).toHaveURL(/\/login\?expired=1/);
  expect((await context.cookies()).some(({ name }) => name === "store_branch_session")).toBe(false);
  const original = await request.get(apiBase + "/stores/" + fixture.store + "/branches", { headers: scope });
  const mainId = (await original.json()).find((item: { slug: string }) => item.slug === "main").id;
  expect((await assign(mainId)).status()).toBe(200);
});

test("real owner, manager and accountant modules load within their workspace", async ({ page, request }) => {
  await login(page, "owner");
  await expect(page).toHaveURL(/\/panel\/owner/);
  await page.goto("/panel/owner?view=stores");
  await expect(page.getByText("Fixture Other", { exact: true }).first()).toBeVisible();
  await page.goto("/panel/owner/operations?unit=branches&store=fixture-other");
  await expect(page.getByRole("heading", { name: "Store and branch settings", exact: true, level: 1 })).toBeVisible();
  await expect(page.getByText("Other Main", { exact: true }).first()).toBeVisible();
  await page.goto("/panel/owner/operations?unit=team&store=default");
  await expect(page.getByRole("heading", { name: "Staff and permissions", exact: true, level: 1 })).toBeVisible();
  await expect(page.getByText(email("cashier"), { exact: true }).first()).toBeVisible();
  await page.goto("/panel/owner/operations?unit=users");
  await expect(page.getByRole("heading", { name: "User accounts", exact: true, level: 1 })).toBeVisible();
  await expect(page.getByRole("table").getByRole("row").nth(1)).toBeVisible();

  await login(page, "manager");
  await expect(page).toHaveURL(/\/panel(?:\?|$)/);
  await page.goto("/panel/operations?unit=products");
  await expect(page.getByRole("heading", { name: "Products", exact: true, level: 1 })).toBeVisible();
  await expect(page.getByText("Fixture Desk Lamp", { exact: true }).first()).toBeVisible();
  await page.goto("/panel/operations?unit=inventory");
  await expect(page.getByRole("heading", { name: "Inventory", exact: true, level: 1 })).toBeVisible();
  await expect(page.getByText("E2E-LAMP", { exact: true }).first()).toBeVisible();
  await page.goto("/panel/operations?unit=orders");
  await expect(page.getByRole("heading", { name: "Orders, shipping and returns", exact: true, level: 1 })).toBeVisible();

  const buyer = setup<string>("token", email("customer"));
  const cashier = setup<string>("token", email("cashier"));
  const cash = await apiOrder(request, buyer, fixture.cash);
  const confirmation = await request.patch(apiBase + "/payments/" + cash.paymentId + "/confirm", {
    headers: scoped(cashier), data: { amount: cash.total, currency_code: "USD" },
  });
  expect(confirmation.status()).toBe(200);
  const { invoice } = await confirmation.json();
  await login(page, "accountant");
  await expect(page).toHaveURL(/\/panel\/staff/);
  await page.goto("/panel/staff?unit=payments&record=" + cash.paymentId);
  await expect(page.getByRole("heading", { name: "Payments", exact: true, level: 1 })).toBeVisible();
  await expect(page.locator('form input[name="amount"]')).toHaveCount(0);
  await page.goto("/panel/staff?unit=invoices&record=" + invoice.id);
  await expect(page.getByRole("heading", { name: "Invoices", exact: true, level: 1 })).toBeVisible();
  await expect(page.getByText(invoice.invoice_number, { exact: true }).first()).toBeVisible();
  const accountant = await token(request, "accountant");
  expect((await request.patch(apiBase + "/payments/" + cash.paymentId + "/confirm", {
    headers: scoped(accountant), data: { amount: cash.total, currency_code: "USD" },
  })).status()).toBe(403);
});

test("real staff Payments filter button follows the selected language", async ({ page }) => {
  await login(page, "cashier");
  await expect(page).toHaveURL(/\/panel\/staff/);
  await page.goto("/panel/staff?unit=payments");
  await expect(page.getByRole("button", { name: "Apply filters", exact: true })).toBeVisible();
  await page.getByRole("combobox", { name: "Language", exact: true }).selectOption("ar");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.getByRole("button", { name: "تطبيق الفلاتر", exact: true })).toBeVisible();
});

test("real cash, Sham Cash and permitted legacy collection expose authoritative invoices", async ({ page, request }, info) => {
  const buyer = setup<string>("token", email("customer"));
  const owner = await token(request, "owner");
  const cashier = setup<string>("token", email("cashier"));
  const cash = await apiOrder(request, buyer, fixture.cash);
  await login(page, "cashier");
  await expect(page).toHaveURL(/\/panel\/staff/);
  const paymentsList = page.getByRole("region", { name: "Payments", exact: true });
  const link = { name: "#" + cash.paymentId, exact: true };
  const paymentRow = paymentsList.getByRole("row").filter({ has: page.getByRole("link", link) });
  await expect(paymentRow.getByRole("cell", { name: String(cash.orderId), exact: true })).toBeVisible();
  await expect(paymentRow.getByRole("cell", { name: /^30(?:\.00)?\s+USD$/ })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Loading section" })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("cashier-payments-loaded.png") });
  await paymentRow.getByRole("link", link).click();
  await page.locator("summary").filter({ hasText: /^Record payment verification$/ }).click();
  const confirmation = page.locator("form").filter({ has: page.locator('[name="amount"]') }).first();
  await confirmation.locator('[name="amount"]').fill(cash.total);
  await confirmation.locator('[name="currency_code"]').selectOption("USD");
  await confirmation.locator('[name="confirm"]').check();
  await confirmation.locator('button[type="submit"],button:not([type])').last().click();
  await expect.poll(async () => {
    const detail = await request.get(apiBase + "/my-orders/" + cash.orderId, { headers: scoped(buyer) });
    return (await detail.json()).invoice?.id ?? null;
  }).not.toBeNull();

  const sham = await apiOrder(request, buyer, fixture.sham);
  await login(page, "customer");
  await expect(page).toHaveURL(/\/shop/);
  await page.goto(shop + "/orders/" + sham.orderId + branch);
  const qr = page.getByRole("img", { name: "Sham Cash receiving QR" });
  await expect(qr).toBeVisible();
  await expect.poll(() => qr.evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await page.getByLabel("Transfer reference", { exact: true }).fill("E2E-" + sham.orderId);
  await page.getByRole("button", { name: "Submit transfer reference" }).click();
  await expect(page.locator("[data-payment-status]")).toHaveText("Awaiting verification");
  const confirm = (amount: string, currency_code: string) => request.patch(apiBase + "/payments/" + sham.paymentId + "/confirm", {
    headers: scoped(cashier), data: { amount, currency_code, transfer_reference: "E2E-" + sham.orderId },
  });
  expect((await confirm("1", "USD")).status()).toBe(422);
  await page.reload();
  await expect(page.locator("[data-shortfall]")).toBeVisible();
  expect((await confirm(sham.total, "SYP")).status()).toBe(422);
  const matched = await confirm(sham.total, "USD");
  expect(matched.status()).toBe(200);
  const repeated = await confirm(sham.total, "USD");
  expect(repeated.status()).toBe(200);
  const invoice = (await repeated.json()).invoice;
  expect(invoice.id).toBe((await matched.json()).invoice.id);
  const invoiceResponse = await request.get(apiBase + "/invoices/" + invoice.id, { headers: scoped(buyer) });
  expect(invoiceResponse.status()).toBe(200);
  expect((await invoiceResponse.json()).sale_order_id).toBe(sham.orderId);
  const orderResponse = await request.get(apiBase + "/my-orders/" + sham.orderId, { headers: scoped(buyer) });
  expect(orderResponse.status()).toBe(200);
  const order = await orderResponse.json();
  expect(order.sale_order_items).toHaveLength(1);
  expect(order.sale_order_items[0].quantity).toBe(2);
  expect(String(order.sale_order_items[0].unit_price_local)).toMatch(/^12\.50*$/);
  expect(String(order.shipping_cost_local)).toMatch(/^5(?:\.0+)?$/);
  expect(String(order.total_local)).toMatch(/^30(?:\.0+)?$/);
  const legacy = await apiOrder(request, buyer, fixture.manual);
  const legacyPayment = await request.patch(apiBase + "/payments/" + legacy.paymentId + "/confirm", {
    headers: scoped(owner), data: { amount: legacy.total, currency_code: "USD" },
  });
  expect(legacyPayment.status()).toBe(200);
  await login(page, "customer");
  await expect(page).toHaveURL(/\/shop/);
  await page.setViewportSize({ width: 360, height: 900 });
  await page.goto(shop + "/invoices/" + invoice.id + branch);
  await expect(page.locator("[data-invoice-number]")).toHaveText(invoice.invoice_number);
  const line = page.getByRole("listitem").filter({ hasText: "Fixture Desk Lamp" });
  await expect(line).toContainText("Fixture Desk Lamp × 2");
  const amounts = page.locator(".checkout-amounts");
  await expect(line.getByText("Unit price", { exact: true }).locator("..").locator("dd")).toHaveText("12.50 USD");
  await expect(line.getByText("Line subtotal", { exact: true }).locator("..").locator("dd")).toHaveText("25.00 USD");
  await expect(amounts.getByText("Shipping cost", { exact: true }).locator("..").locator("dd")).toHaveText("5.00 USD");
  await expect(amounts.getByText("Total", { exact: true }).locator("..").locator("dd")).toHaveText("30.00 USD");
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.screenshot({ path: info.outputPath("invoice-mobile.png") });
  await page.goto(shop + "/account" + branch + "&view=payments");
  await expect(page.getByRole("heading", { name: "Payments" })).toBeVisible();
  await expect(page.getByText("Fixture Manual Collection").first()).toBeVisible();
});

test("real invalid credentials, password change and account closure", async ({ page, context }) => {
  await login(page, "closable", "NotThePassword99");
  await expect(page.getByRole("alert")).toBeVisible();
  await login(page, "closable", password, "?continue=" + encodeURIComponent(shop + "/account" + branch + "&view=profile"));
  await expect(page).toHaveURL(/\/account/);
  const form = page.locator("form").filter({ has: page.locator('[name="current_password"]') });
  await form.locator('[name="current_password"]').fill("WrongPassword-32!");
  await form.locator('[name="password"]').fill("ChangedFixture-99!");
  await form.locator('[name="password_confirmation"]').fill("ChangedFixture-99!");
  await form.getByRole("button", { name: "Change password" }).click();
  await expect(form.getByRole("alert").first()).toBeVisible();
  expect((await context.cookies()).some(({ name }) => name === "shop_customer")).toBe(true);
  await form.locator('[name="current_password"]').fill(password);
  await form.locator('[name="password"]').fill("ChangedFixture-99!");
  await form.locator('[name="password_confirmation"]').fill("ChangedFixture-99!");
  await form.getByRole("button", { name: "Change password" }).click();
  await expect(page).toHaveURL(/password=reset/);
  expect((await context.cookies()).some(({ name }) => name === "shop_customer")).toBe(false);
  await login(page, "closable", "ChangedFixture-99!", "?continue=" + encodeURIComponent(shop + "/account" + branch + "&view=profile"));
  await expect(page).toHaveURL(/\/account/);
  await page.getByRole("button", { name: "Close my account", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Close my account", exact: true }).click();
  await expect(page).not.toHaveURL(/\/account/);
  expect((await context.cookies()).some(({ name }) => name === "shop_customer")).toBe(false);
});

test("real verified registration, phone login and neutral password recovery", async ({ page, request }) => {
  const tag = "register-" + Date.now();
  const phone = "+963944" + String(Date.now()).slice(-6);
  await page.goto("/shop/register");
  await page.getByLabel("First name", { exact: true }).fill("Registered");
  await page.getByLabel("Last name", { exact: true }).fill("Fixture");
  await page.getByLabel("Email address", { exact: true }).fill(email(tag));
  await page.locator('input[name="phone"][autocomplete="tel"]:visible').fill(phone);
  await page.locator('input[name="password"]:visible').fill(password);
  await page.locator('[name="password_confirmation"]').fill(password);
  await page.locator("form.auth-form button.primary").click();
  await expect(page).toHaveURL(/\/shop\/verify-email/);
  const denied = await request.post(apiBase + "/login", { data: { email: email(tag), password, audience: "workspace" } });
  expect(denied.status()).toBe(403);
  expect((await denied.json()).code).toBe("email_verification_required");
  const verification = setup<string>("otp", email(tag), "verify");
  expect(verification).toMatch(/^[A-Za-z0-9_]{12}$/);
  await page.locator('input[name="code"]').fill(verification);
  await page.getByRole("button", { name: "Verify email", exact: true }).click();
  await expect(page).toHaveURL(/\/login\?verified=1/);
  await page.getByRole("button", { name: "Phone number", exact: true }).click();
  await page.locator('input[name="phone"][autocomplete="username"]:visible').fill(phone);
  await page.locator('input[name="password"]:visible').fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/shop/);
  const old = await token(request, tag);
  const missing = await request.post(apiBase + "/password/forgot", { data: { email: email("unknown-fixture") } });
  expect(missing.status()).toBe(202);
  await page.goto("/shop/forgot-password");
  await page.getByLabel("Email address", { exact: true }).fill(email(tag));
  await page.getByRole("button", { name: "Send reset code" }).click();
  await expect(page).toHaveURL(/\/shop\/reset-password/);
  const code = setup<string>("otp", email(tag), "reset");
  await page.locator('input[name="code"]:visible').fill(code);
  await page.locator('input[name="password"]:visible').fill("RecoveredFixture-58!");
  await page.locator('input[name="password_confirmation"]:visible').fill("RecoveredFixture-58!");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page).toHaveURL(/password=reset/);
  expect((await request.get(apiBase + "/userme", { headers: scoped(old) })).status()).toBe(401);
  const replay = await request.post(apiBase + "/password/reset", { data: {
    email: email(tag), code, password, password_confirmation: password,
  } });
  expect(replay.status()).toBe(422);

  const profileUrl = shop + "/account" + branch + "&view=profile";
  await login(page, tag, "RecoveredFixture-58!", "?continue=" + encodeURIComponent(profileUrl));
  await expect(page).toHaveURL(/\/account/);
  const profile = page.locator("form.account-form:visible").filter({ has: page.locator('input[name="email"]') });
  await expect(profile.locator('input[name="phone"]')).toHaveValue(phone);
  await profile.locator('input[name="email"]').fill(email("other"));
  await profile.getByRole("button", { name: "Save changes" }).click();
  await expect(profile.locator('input[name="email"]')).toHaveAttribute("aria-invalid", "true");
  const updated = "updated-" + tag;
  await profile.locator('input[name="email"]').fill(email(updated).toUpperCase());
  await profile.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(/\/shop\/verify-email/);
  const newCode = setup<string>("otp", email(updated), "verify");
  await page.locator('input[name="code"]:visible').fill(newCode);
  await page.getByRole("button", { name: "Verify email", exact: true }).click();
  await expect(page).toHaveURL(/verified=1/);
});

test("real admin cart details and stale checkout quote keep authoritative state", async ({ page, request }, info) => {
  const buyer = setup<string>("token", email("customer"));
  const headers = scoped(buyer);
  const current = await request.get(apiBase + "/Cartuser", { headers });
  if ((await current.json()).data.total_quantity > 0) await request.delete(apiBase + "/Cartuser", { headers });
  const add = await request.post(apiBase + "/Cartuser", { headers, data: { product_variant_id: fixture.variant, quantity: 2 } });
  expect(add.status()).toBe(201);
  const { cart_id: cartId, item } = await add.json();
  await login(page, "owner");
  await expect(page).toHaveURL(/\/panel\/owner/);
  await page.goto("/panel/owner/operations?store=default&branch=main&unit=carts&record=" + cartId);
  await expect(page.getByText("Fixture Desk Lamp", { exact: true })).toBeVisible();
  await expect(page.getByText("E2E-LAMP", { exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath("admin-cart-details.png") });
  await login(page, "customer");
  await expect(page).toHaveURL(/\/shop/);
  await page.goto(shop + "/checkout" + branch + "&payment=" + fixture.cash);
  const addressPanel = page.locator(".checkout-address");
  await expect(page.locator(".checkout-products li")).toContainText("Fixture Desk Lamp");
  await expect(page.locator(".checkout-products li")).toContainText("25.00 USD");
  await addressPanel.getByRole("button", { name: "Add an address" }).click();
  await expect(page.getByRole("button", { name: "Calculate total" })).toBeDisabled();
  for (const [field, value] of Object.entries({ address_line: "Checkout Lane", city: "Damascus", country: "Syria", postal_code: "3200" })) {
    await addressPanel.locator(`input[name="${field}"]`).fill(value);
  }
  await addressPanel.getByRole("button", { name: "Save address" }).click();
  await expect(page.locator(".checkout-destination")).toContainText("Checkout Lane");
  await addressPanel.getByRole("button", { name: "Edit address" }).click();
  await addressPanel.locator('input[name="address_line"]').fill("Checkout Lane 2");
  await addressPanel.getByRole("button", { name: "Save address" }).click();
  await expect(page.locator(".checkout-destination")).toContainText("Checkout Lane 2");
  await page.reload();
  await expect(page.locator(".checkout-destination")).toContainText("Checkout Lane 2");
  await expect(page.locator('input[name="payment"]:checked')).toHaveValue(String(fixture.cash));
  await page.getByRole("button", { name: "Calculate total" }).click();
  await expect(page.locator("[data-checkout-total]")).toContainText("30.00");
  expect((await request.put(apiBase + "/Cartuser/" + item.id, { headers, data: { quantity: 3 } })).status()).toBe(200);
  await page.getByRole("button", { name: "Place order" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "The total changed" })).toBeVisible();
  await expect(page.locator("header .cart-count")).toHaveText("3");
  await expect(page.locator(".checkout-products li")).toContainText("Quantity 3");
  await expect(page).toHaveURL(/\/checkout/);
  await page.getByRole("button", { name: "Calculate total" }).click();
  await expect(page.locator("[data-checkout-total]")).toContainText("42.50");
  expect((await request.delete(apiBase + "/Cartuser", { headers })).status()).toBe(200);
});

async function addressReviewBuyer(request: APIRequestContext) {
  const headers = scoped(setup<string>("token", email("other")));
  // A rejected checkout intentionally leaves the cart intact, even if a test stops there.
  const cart = await request.get(apiBase + "/Cartuser", { headers });
  expect(cart.status()).toBe(200);
  if ((await cart.json()).data.total_quantity > 0) {
    expect((await request.delete(apiBase + "/Cartuser", { headers })).status()).toBe(200);
  }
  const addresses = async () => {
    const result = await request.get(apiBase + "/addressuser", { headers });
    expect(result.status()).toBe(200);
    return (await result.json()).address as { id: number; address_line: string }[];
  };
  const existing = await addresses();
  for (const address of existing.filter(a => ["Review Street 82", "Mobile Street 82"].includes(a.address_line))) {
    expect((await request.delete(apiBase + "/addressuser/" + address.id, { headers })).status()).toBe(200);
  }
  return { headers, addresses, first: existing.find(a => a.address_line === "Fixture Street 1")! };
}

test("delivery address review blocks edits in another tab and allows a fresh cash checkout", async ({ page, context, request }) => {
  const { headers, addresses, first } = await addressReviewBuyer(request);
  const created = await request.post(apiBase + "/addressuser", { headers,
    data: { address_line: "Review Street 82", city: "Damascus", country: "Syria", postal_code: "0123" } });
  expect(created.ok()).toBe(true);
  const chosen = (await addresses()).find(a => a.address_line === "Review Street 82")!;
  const add = await request.post(apiBase + "/Cartuser", { headers, data: { product_variant_id: fixture.variant, quantity: 2 } });
  expect(add.status()).toBe(201);
  await login(page, "other");
  await expect(page).toHaveURL(/\/shop/);
  await page.goto(shop + "/checkout" + branch + "&address=" + chosen.id + "&payment=" + fixture.cash);
  const review = page.getByRole("button", { name: "Calculate total" });
  const place = page.getByRole("button", { name: "Place order" });
  const picker = page.locator('select[name="address_id"]');
  await review.click();
  await expect(place).toBeVisible();
  await picker.selectOption(String(first.id));
  await expect(review).toBeVisible();
  await picker.selectOption(String(chosen.id));
  await expect(review).toBeVisible();
  await review.click();
  await expect(place).toBeVisible();

  const second = await context.newPage();
  await second.goto(shop + "/account" + branch + "&view=addresses");
  const row = second.locator(".account-address-list li").filter({ hasText: "Review Street 82" });
  await row.locator("summary").click();
  await row.locator('input[name="city"]').fill("Aleppo");
  await row.getByRole("button", { name: "Save address" }).click();
  await expect(row).toContainText("Aleppo");
  await second.close();
  await place.click();
  await expect(page.locator(".checkout-summary").getByRole("alert")).toHaveText(
    "The delivery address has changed since you reviewed your order. Please review the address again before confirming.",
  );
  await expect(page.locator(".checkout-destination")).toContainText("Aleppo");
  await expect(page.locator("[data-checkout-total]")).toHaveCount(0);
  await expect(place).toHaveCount(0);
  await review.click();
  await place.click();
  await expect(page).toHaveURL(/\/orders\/\d+/);
  const orderId = page.url().match(/orders\/(\d+)/)![1];
  expect((await request.delete(apiBase + "/addressuser/" + chosen.id, { headers })).status()).toBe(200);
  const order = await request.get(apiBase + "/my-orders/" + orderId, { headers });
  expect((await order.json()).address.city).toBe("Aleppo");
});

test("delivery address review handles deletion on mobile in Arabic with Sham Cash", async ({ page, context, request, baseURL }) => {
  const { headers } = await addressReviewBuyer(request);
  const result = await request.post(apiBase + "/addressuser", { headers,
    data: { address_line: "Mobile Street 82", city: "Damascus", country: "Syria", postal_code: "1234" } });
  expect(result.ok()).toBe(true);
  const add = await request.post(apiBase + "/Cartuser", { headers, data: { product_variant_id: fixture.variant, quantity: 1 } });
  expect(add.status()).toBe(201);
  await login(page, "other");
  await expect(page).toHaveURL(/\/shop/);
  await page.setViewportSize({ width: 390, height: 844 });
  await context.addCookies([{ name: "ecommerce-shop-locale", value: "ar", url: baseURL! }]);
  await page.goto(shop + "/checkout" + branch + "&payment=" + fixture.sham);
  await expect(page.locator(".checkout-destination")).toContainText("Mobile Street 82");
  const id = await page.locator('select[name="address_id"]').inputValue();
  const review = page.getByRole("button", { name: "احسب الإجمالي" });
  const place = page.getByRole("button", { name: "تأكيد الطلب" });
  await review.click();
  await expect(place).toBeVisible();
  expect((await request.delete(apiBase + "/addressuser/" + id, { headers })).status()).toBe(200);
  await place.click();
  await expect(page.locator(".checkout-summary").getByRole("alert")).toHaveText(
    "تغيّر عنوان التوصيل منذ مراجعة الطلب. يرجى مراجعة العنوان مجدداً قبل التأكيد.",
  );
  await expect(page.locator(".checkout-destination")).toContainText("Fixture Street 1");
  await expect(place).toHaveCount(0);
  await review.click();
  await place.click();
  await expect(page).toHaveURL(/\/orders\/\d+/);
  await expect(page.locator(".payment-qr img")).toBeVisible();
});

for (const locale of ["en", "ar"] as const) {
  test("non-positive checkout is blocked at quote and confirmation in " + locale, async ({ page, context, request, baseURL }) => {
    const { headers } = await addressReviewBuyer(request);
    const staff = scoped(setup<string>("token", email("manager")));
    const ar = locale === "ar";
    const changeShipping = async (cost: string) => {
      const result = await request.put(apiBase + "/updateSHMethByAdmin/" + fixture.shipping + "/admin", {
        headers: staff, data: { cost },
      });
      expect(result.status()).toBe(201);
    };
    const changePrice = async (price: string) => {
      const result = await request.put(apiBase + "/updateVariant/" + fixture.variant, { headers: staff, data: { price } });
      expect(result.status()).toBe(200);
    };
    const orderCount = async () => {
      const result = await request.get(apiBase + "/my-orders", { headers });
      expect(result.ok()).toBe(true);
      return (await result.json()).length as number;
    };
    const before = await orderCount();
    try {
      await changePrice("0.00");
      const added = await request.post(apiBase + "/Cartuser", { headers, data: { product_variant_id: fixture.variant, quantity: 1 } });
      expect(added.status()).toBe(201);
      await login(page, "other");
      await expect(page).toHaveURL(/\/shop/);
      await context.addCookies([{ name: "ecommerce-shop-locale", value: locale, url: baseURL! }]);
      await page.goto(shop + "/checkout" + branch + "&shipping=" + fixture.shipping + "&payment=" + (ar ? fixture.sham : fixture.cash));
      const review = page.getByRole("button", { name: ar ? "احسب الإجمالي" : "Calculate total" });
      const confirm = page.getByRole("button", { name: ar ? "تأكيد الطلب" : "Place order" });
      const summary = page.locator(".checkout-summary");
      const total = summary.locator("[data-checkout-total]");
      const message = ar ? "يجب أن يكون إجمالي الطلب أكبر من صفر" : "The order total must be greater than zero";
      await review.click();
      await expect(total).toHaveText("5.00 USD");
      await changeShipping("0.00");
      await confirm.click();
      await expect(summary.getByRole("alert")).toContainText(message);
      await expect(total).toHaveCount(0);
      await expect(confirm).toHaveCount(0);
      await page.reload();
      await review.click();
      await expect(summary.getByRole("alert")).toContainText(message);
      await expect(confirm).toHaveCount(0);
      expect(await orderCount()).toBe(before);
      await changePrice("12.50");
      await page.reload();
      await review.click();
      await expect(total).toHaveText("12.50 USD");
      await confirm.click();
      await expect(page).toHaveURL(/\/orders\/\d+/);
      expect(await orderCount()).toBe(before + 1);
    } finally {
      await changePrice("12.50");
      await changeShipping("5.00");
    }
  });

  test("cart identity requires a fresh review for same-price changes in " + locale, async ({ page, context, request, baseURL }, info) => {
    const { headers } = await addressReviewBuyer(request);
    const staff = scoped(setup<string>("token", email("manager")));
    const ar = locale === "ar";
    const spec = await request.post(apiBase + "/AdminSpecification", { headers: staff, data: { name: ar ? "اللون" : "Colour" } });
    expect(spec.status()).toBe(201);
    const specId = (await spec.json()).specification.id;
    const created = await request.post(apiBase + "/Adminvariantspecification", {
      headers: staff, data: { product_variant_id: fixture.variant, specification_id: specId, value: ar ? "أزرق" : "Blue" },
    });
    expect(created.status()).toBe(201);
    const optionUrl = apiBase + "/Adminvariantspecification/" + (await created.json())["Variant Specifications"].id;
    const variantUrl = apiBase + "/updateVariant/" + fixture.variant;
    const orders = async () => (await (await request.get(apiBase + "/my-orders", { headers })).json()).length as number;
    const before = await orders();
    try {
      const add = await request.post(apiBase + "/Cartuser", { headers, data: { product_variant_id: fixture.variant, quantity: 2 } });
      expect(add.status()).toBe(201);
      await login(page, "other");
      await expect(page).toHaveURL(/\/shop/);
      await context.addCookies([{ name: "ecommerce-shop-locale", value: locale, url: baseURL! }]);
      await page.goto(shop + "/checkout" + branch + "&payment=" + (ar ? fixture.sham : fixture.cash));
      const row = page.locator(".checkout-products li");
      const review = page.getByRole("button", { name: ar ? "احسب الإجمالي" : "Calculate total" });
      const confirm = page.getByRole("button", { name: ar ? "تأكيد الطلب" : "Place order" });
      const changed = page.locator(".checkout-summary").getByRole("alert");
      const capture = async (state: string, mobile: boolean, dark: boolean) => {
        await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1366, height: 920 });
        const theme = dark ? "dark" : "sky";
        if (await page.locator("html").getAttribute("data-theme") !== theme) {
          await page.locator("header .theme-switch").click();
        }
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await expect(page.locator("html")).toHaveAttribute("dir", ar ? "rtl" : "ltr");
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await page.screenshot({ path: info.outputPath(locale + "-" + state + "-" + (mobile ? "mobile" : "desktop") + "-" + theme + ".png"),
          fullPage: true, animations: "disabled" });
      };
      await expect(row).toContainText("E2E-LAMP");
      expect((await request.put(variantUrl, { headers: staff, data: { sku: "LAMP-822" } })).ok()).toBe(true);
      await review.click();
      await expect(changed).toContainText(ar ? "تغيّرت محتويات السلة" : "Your cart has changed");
      await expect(row).toContainText("LAMP-822");
      await expect(confirm).toHaveCount(0);
      await review.click();
      await expect(page.locator("[data-checkout-total]")).toHaveText("30.00 USD");
      await expect(row).toContainText(ar ? "أزرق" : "Blue");
      const updated = ar ? "أخضر" : "Green";
      expect((await request.put(optionUrl, { headers: staff, data: { value: updated } })).ok()).toBe(true);
      await confirm.click();
      await expect(changed).toContainText(ar ? "تغيّرت محتويات السلة" : "Your cart has changed");
      await expect(row).toContainText(updated);
      await expect(confirm).toHaveCount(0);
      await expect(page.locator("[data-checkout-total]")).toHaveCount(0);
      expect(await orders()).toBe(before);
      await capture("changed", ar, false);
      await capture("changed", !ar, true);
      await review.click();
      await expect(page.locator("[data-checkout-total]")).toHaveText("30.00 USD");
      await capture("review", !ar, false);
      await capture("review", ar, true);
      await confirm.click();
      await expect(page).toHaveURL(/\/orders\/\d+/);
      expect(await orders()).toBe(before + 1);
    } finally {
      expect((await request.put(variantUrl, { headers: staff, data: { sku: "E2E-LAMP" } })).ok()).toBe(true);
      expect((await request.delete(optionUrl, { headers: staff })).ok()).toBe(true);
      expect((await request.delete(apiBase + "/AdminSpecification/" + specId, { headers: staff })).ok()).toBe(true);
    }
  });
}

test("branch manager can ship an eligible order and read related records without cashier controls", async ({ page, request }) => {
  const buyer = setup<string>("token", email("customer"));
  const cashier = setup<string>("token", email("cashier"));
  const branchManager = await token(request, "branch");
  const record = await apiOrder(request, buyer, fixture.cash);
  const paymentPath = apiBase + "/payments/" + record.paymentId + "/confirm";
  const data = { amount: record.total, currency_code: "USD" };
  expect((await request.patch(paymentPath, { headers: scoped(branchManager), data })).status()).toBe(403);
  expect((await request.patch(paymentPath, { headers: scoped(cashier), data })).status()).toBe(200);
  await login(page, "branch");
  await expect(page).toHaveURL(/\/panel\/staff/);
  const body = page.locator(".panel-body:visible");
  const detail = "/panel/staff?store=default&branch=main&unit=orders&record=" + record.orderId;
  await page.goto(detail);
  const form = body.locator(".branch-task form");
  const status = form.locator("select[name=status]");
  await expect(status).toHaveValue("ready");
  await form.getByRole("button").click();
  await expect(body.locator(".work-record-highlights")).toContainText("Ready");
  await status.selectOption("shipped");
  await form.locator("input[name=carrier]").fill("Fixture delivery");
  await form.locator("input[name=tracking_number]").fill("BRANCH-TRACK");
  await form.getByRole("button").click();
  await expect(body.locator(".work-record-highlights")).toContainText("Shipped");
  await page.reload();
  await expect(body.locator(".panel-details")).toContainText(["Shipped", "BRANCH-TRACK"]);
  await body.getByRole("link", { name: "View invoice" }).click();
  await expect(body).toContainText("INV-");
  await body.getByRole("link", { name: "View order" }).click();
  await body.getByRole("link", { name: "View payment" }).click();
  await expect(page).toHaveURL(new RegExp("unit=payments&record=" + record.paymentId + "$"));
  await expect(body.locator(".work-record-highlights")).toContainText("Paid");
  await expect(body.locator("form")).toHaveCount(0);
  expect((await request.get(apiBase + "/saleOrder/" + record.orderId, { headers: scoped(branchManager, "west") })).status()).toBe(403);
  const inbox = async () => (await (await request.get(apiBase + "/notifications", { headers: scoped(branchManager) })).json()).unread_count;
  const before = await inbox();
  expect(before).toBeGreaterThan(0);
  await page.goto("/panel/staff?unit=notifications");
  await body.locator("a[href*='record=']").first().click();
  await body.getByRole("button", { name: "Mark as read", exact: true }).click();
  await expect.poll(inbox).toBe(before - 1);
  await body.getByRole("link", { name: "Back to results" }).click();
  if (before > 1) {
    await body.getByRole("button", { name: "Mark all as read" }).click();
    await expect.poll(inbox).toBe(0);
  }
  await expect(body.getByRole("button", { name: "Mark all as read" })).toHaveCount(0);
});

test("real shipment, partial return and recorded refund for an eligible order", async ({ page, request }, info) => {
  const buyer = setup<string>("token", email("customer"));
  const other = await token(request, "other");
  const cashier = setup<string>("token", email("cashier"));
  const branchManager = await token(request, "branch");
  const owner = await token(request, "owner");
  const record = await apiOrder(request, buyer, fixture.cash);
  expect((await request.get(apiBase + "/my-orders/" + record.orderId, { headers: scoped(other) })).status()).toBe(404);
  expect((await request.patch(apiBase + "/payments/" + record.paymentId + "/confirm", { headers: scoped(cashier),
    data: { amount: record.total, currency_code: "USD" },
  })).status()).toBe(200);
  for (const status of ["ready", "shipped", "delivered"]) {
    const response = await request.patch(apiBase + "/saleOrder/" + record.orderId + "/shipment", {
      headers: scoped(branchManager), data: { status, carrier: "Synthetic Delivery", tracking_number: "E2E-TRACK-01" },
    });
    expect(response.status()).toBe(200);
  }
  await login(page, "customer");
  await expect(page).toHaveURL(/\/shop/);
  const detail = shop + "/orders/" + record.orderId + branch;
  await page.goto(detail);
  await expect(page.getByText("E2E-TRACK-01", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel order", exact: true })).toHaveCount(0);
  await page.getByText("Request a return", { exact: true }).click();
  await page.locator('textarea[name="reason"]').fill("Synthetic return");
  await page.getByRole("button", { name: "Submit return request" }).click();
  await expect(page.locator(".order-receipt")).toContainText("Requested");
  const current = await request.get(apiBase + "/my-orders/" + record.orderId, { headers: scoped(buyer) });
  const entry = (await current.json()).returns[0];
  const transition = (data: Record<string, unknown>) => request.patch(apiBase + "/saleOrder/" + record.orderId + "/returns/" + entry.id, {
    headers: scoped(owner), data,
  });
  expect((await transition({ status: "approved" })).status()).toBe(200);
  const receipt = await transition({ status: "received", restock: true });
  expect(receipt.status()).toBe(200);
  const received = await receipt.json();
  expect((await transition({ status: "refunded", amount: received.refund_amount, currency_code: "USD", refund_reference: "E2E-REFUND-" + entry.id })).status()).toBe(200);
  await page.goto(detail);
  await expect(page.getByText("Refund recorded", { exact: false })).toBeVisible();
  await expect(page.locator("[data-refund-summary]")).toContainText("12.50 USD");
  await expect(page.locator("[data-refund-summary]")).toContainText("17.50 USD");
  await expect(page.locator("[data-confirmed]")).toHaveText("30.00 USD");
  await page.screenshot({ path: info.outputPath("shipment-and-recorded-refund.png"), fullPage: true });
  await page.goto(shop + "/invoices/" + (await current.json()).invoice.id + branch);
  await expect(page.locator(".order-receipt")).toContainText("30.00 USD");
  await expect(page.locator("[data-refund-summary]")).toContainText("12.50 USD");
  await expect(page.locator("[data-refund-summary]")).toContainText("17.50 USD");
});

test("customer payment lifecycle from checkout to authenticated invoice and history", async ({ page, request, context, baseURL }, info) => {
  const buyer = setup<string>("token", email("customer"));
  const cashier = setup<string>("token", email("cashier"));
  const headers = scoped(buyer);
  // Optional local receipt image for visual verification. Never send to an external provider.
  if (process.env.E2E_SHAM_QR) {
    expect(new URL(apiBase).hostname).toBe("127.0.0.1");
    const uploaded = await request.post(apiBase + "/admin/payment-methods/sham-cash/qr", {
      headers: scoped(await token(request, "owner")), maxRedirects: 0,
      multipart: { qr_image: { name: "receipt.png", mimeType: "image/png", buffer: readFileSync(process.env.E2E_SHAM_QR) } },
    });
    expect(uploaded.status()).toBe(200);
  }
  await login(page, "customer");
  await expect(page).toHaveURL(/\/shop/);
  const shot = async (name: string) => {
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    if (["sham", "mobile", "dark", "reference"].includes(name)) {
      await page.locator(".payment-qr img").evaluate(element => (element as HTMLImageElement).decode());
    }
    await page.screenshot({ path: info.outputPath(name + ".png"), fullPage: true, animations: "disabled" });
  };
  const status = page.locator("[data-payment-status]");
  const reference = page.getByLabel("Transfer reference", { exact: true });
  const submit = page.getByRole("button", { name: "Submit transfer reference" });
  const refresh = page.getByRole("button", { name: "Refresh payment status" });
  const cash = await apiOrder(request, buyer, fixture.cash);
  await page.goto(shop + "/orders/" + cash.orderId + branch);
  await expect(page.locator(".transfer-amount")).toContainText("30.00 USD");
  await expect(page.locator("[data-confirmed]")).toHaveText("0.00 USD");
  await expect(page.locator(".payment-note")).toContainText("cashier");
  await expect(reference).toHaveCount(0);
  await expect(status).toHaveText("Awaiting collection");
  await shot("cash");
  const added = await request.post(apiBase + "/Cartuser", { headers, data: { product_variant_id: fixture.variant, quantity: 2 } });
  expect([200, 201]).toContain(added.status());
  await page.goto(shop + "/checkout" + branch + "&payment=" + fixture.sham);
  await page.getByRole("button", { name: "Calculate total" }).click();
  await expect(page.locator("[data-checkout-total]")).toHaveText("30.00 USD");
  await page.getByRole("button", { name: "Place order" }).click();
  await expect(page).toHaveURL(/\/orders\/\d+/);
  await expect(status).toHaveText("Awaiting payment");
  const orderId = Number(page.url().match(/orders\/(\d+)/)![1]);
  const paymentApi = apiBase + "/my-orders/" + orderId + "/sham-cash";
  const initial = await (await request.get(paymentApi, { headers })).json();
  expect(initial.invoice).toBeNull();
  const transfer = "SHAM-" + orderId;
  const confirm = (amount: string, currency_code = "USD") => request.patch(apiBase + "/payments/" + initial.payment_id + "/confirm", {
    headers: scoped(cashier), data: { amount, currency_code, transfer_reference: transfer },
  });
  const qr = page.locator(".payment-qr img");
  await expect.poll(() => qr.evaluate(e => (e as HTMLImageElement).naturalWidth)).toBeGreaterThan(process.env.E2E_SHAM_QR ? 100 : 0);
  await shot("sham");
  await page.locator(".payment-guide").screenshot({ path: info.outputPath("instructions.png") });
  await page.locator(".payment-qr").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect.poll(() => dialog.locator("img").evaluate(e => (e as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await page.screenshot({ path: info.outputPath("viewer.png") });
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Copy amount" }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe("30.00");
  await page.evaluate(() => localStorage.setItem("ecommerce-shop-theme", "dark"));
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(qr).toBeVisible();
  await shot("dark");
  await page.evaluate(() => localStorage.setItem("ecommerce-shop-theme", "sky"));
  await context.addCookies([{ name: "ecommerce-shop-locale", value: "ar", url: baseURL! }]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator(".payment-guide")).toContainText("خطوات التحويل");
  await shot("mobile");
  await context.addCookies([{ name: "ecommerce-shop-locale", value: "en", url: baseURL! }]);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(shop + "/account" + branch + "&view=payments");
  const row = page.locator('[data-payment-id="' + initial.payment_id + '"]');
  await row.getByRole("link", { name: "Complete payment" }).click();
  await reference.fill("-invalid!");
  await submit.click();
  await expect(page.locator("#reference-error")).toBeVisible();
  expect((await (await request.get(paymentApi, { headers })).json()).transfer_reference).toBeNull();
  await page.reload();
  await reference.fill(transfer);
  await shot("reference");
  await submit.click();
  await expect(status).toHaveText("Awaiting verification");
  await page.reload();
  await expect(status).toHaveText("Awaiting verification");
  await expect(page.locator("[data-invoice-number]")).toHaveCount(0);
  await expect(page.locator("[data-confirmed]")).toHaveText("0.00 USD");
  await shot("pending");
  await page.goto(shop + "/orders" + branch);
  const listLink = page.locator(".order-list a").filter({ hasText: "Order #" + orderId }).first();
  await expect(listLink).toContainText("Awaiting verification");
  await listLink.click();
  await expect(status).toHaveText("Awaiting verification");
  await page.locator(".payment-correction summary").click();
  await reference.fill(transfer.toLowerCase());
  await submit.click();
  await expect(page.locator("#reference-error")).toContainText("already been submitted");
  expect((await confirm("20")).status()).toBe(422);
  await refresh.click();
  await expect(page.locator("[data-shortfall]")).toHaveText("10.00 USD");
  await expect(page.locator("[data-confirmed]")).toHaveText("0.00 USD");
  await expect(page.locator("[data-invoice-number]")).toHaveCount(0);
  await expect(reference).toHaveCount(0);
  await shot("underpaid");
  await page.goto(shop + "/account" + branch + "&view=payments");
  await expect(row).toContainText("below the required amount");
  await expect(row.getByRole("link", { name: /Invoice/ })).toHaveCount(0);
  await row.getByRole("link", { name: "View order #" + orderId }).click();
  await expect(page.locator("[data-shortfall]")).toHaveText("10.00 USD");
  expect((await confirm("31")).status()).toBe(422);
  await refresh.click();
  await expect(page.locator(".transfer-review")).toContainText("31.00 USD");
  await expect(page.locator("[data-shortfall]")).toHaveCount(0);
  expect((await confirm("30", "SYP")).status()).toBe(422);
  await refresh.click();
  await expect(page.locator(".transfer-review")).toContainText("30 SYP");
  await expect(status).toHaveText("Under review");
  await shot("review");
  const matched = await confirm("30");
  expect(matched.status()).toBe(200);
  const invoice = (await matched.json()).invoice;
  // No click or reload: the active verification poll must pick up the backend confirmation.
  await expect(status).toHaveText("Paid", { timeout: 35_000 });
  await expect(page.locator("[data-confirmed]")).toHaveText("30.00 USD");
  await expect(page.locator("[data-invoice-number]")).toHaveText(invoice.invoice_number);
  await shot("paid");
  await page.getByRole("link", { name: "Payment history" }).click();
  await expect(row).toContainText("Paid");
  await expect(row).toContainText(transfer);
  await expect(row).toContainText(invoice.invoice_number);
  await shot("history");
  await row.getByRole("link", { name: /Invoice/ }).click();
  await expect(page.locator("[data-invoice-number]")).toHaveText(invoice.invoice_number);
  const other = await apiOrder(request, buyer, fixture.sham);
  await page.goto(shop + "/orders/" + other.orderId + branch);
  await reference.fill(transfer);
  await submit.click();
  await expect(page.locator("#reference-error")).toContainText("another order");
  await expect(status).toHaveText("Awaiting payment");
});

for (const locale of ["en", "ar"] as const) {
  test("Sham Cash conflict across customer tabs and staff review (" + locale + ")", async ({ page, context, request, baseURL }, info) => {
    const buyer = setup<string>("token", email("customer"));
    const headers = scoped(buyer);
    const { orderId, paymentId, total } = await apiOrder(request, buyer, fixture.sham);
    const url = shop + "/orders/" + orderId + branch;
    const endpoint = apiBase + "/my-orders/" + orderId + "/sham-cash";
    const current = async () => {
      const state = await request.get(endpoint, { headers });
      expect(state.status()).toBe(200);
      return state.json();
    };
    const first = "FIRST-" + orderId;
    const updated = "CORRECT-" + orderId;
    const stale = "STALE-" + orderId;
    await context.addCookies([
      { name: "shop_customer", value: buyer, domain: "127.0.0.1", path: "/", httpOnly: true },
      { name: "ecommerce-shop-locale", value: locale, url: baseURL! },
    ]);
    if (locale === "ar") {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.addInitScript(() => localStorage.setItem("ecommerce-shop-theme", "dark"));
      expect((await request.post(endpoint + "/reference", {
        headers, data: { transfer_reference: first, expected_transfer_reference: null },
      })).status()).toBe(200);
    }
    const other = await context.newPage();
    const draft = async (tab: Page, value: string, correction = true) => {
      if (correction) await tab.locator(".payment-correction summary").click();
      await tab.locator(".payment-reference input").fill(value);
    };
    const send = (tab: Page) => tab.locator(".payment-reference button[type=submit]").click();
    const warning = page.locator("[data-reference-conflict]");
    await other.goto(url);
    await page.goto(url);
    await draft(page, stale, locale === "ar");
    const winner = locale === "ar" ? updated : first;
    await draft(other, winner, locale === "ar");
    await send(other);
    await expect(other.locator(".payment-finances")).toContainText(winner);
    await expect(other.locator("[data-reference-conflict]")).toHaveCount(0);
    await page.bringToFront();
    // The first form submits an explicit null. The correction stays open through a real poll.
    if (locale === "en") await send(page);
    await expect(warning).toContainText(locale === "ar" ? "لم يُحفظ تعديلك" : "Your edit was not saved", { timeout: 35000 });
    await expect(page.locator(".payment-finances")).toContainText(winner);
    await expect(page.locator(".payment-reference")).toHaveCount(0);
    expect(await current()).toMatchObject({ transfer_reference: winner, verification_status: "awaiting_verification", invoice: null });
    await page.locator(".order-payment").screenshot({ path: info.outputPath("conflict-" + locale + ".png"), animations: "disabled" });

    await warning.getByRole("button").click();
    await draft(page, stale);
    if (locale === "en") {
      // Another customer tab corrects the number before this tab submits its own correction.
      await draft(other, updated);
      await send(other);
      await expect(other.locator(".payment-finances")).toContainText(updated);
      await send(page);
      await expect(warning).toBeVisible();
      await expect(page.locator(".payment-finances")).toContainText(updated);
      expect(await current()).toMatchObject({ transfer_reference: updated, invoice: null });
      await warning.getByRole("button").click();
      await draft(page, "REVIEWED-" + orderId);
      await send(page);
      await expect(page.locator(".payment-finances")).toContainText("REVIEWED-" + orderId);
      await expect(warning).toHaveCount(0);
    } else {
      const cashier = setup<string>("token", email("cashier"));
      expect((await request.patch(apiBase + "/payments/" + paymentId + "/confirm", {
        headers: scoped(cashier), data: { amount: total, currency_code: "USD", transfer_reference: updated },
      })).status()).toBe(200);
      await send(page);
      await expect(warning).toBeVisible();
      await expect(page.locator("[data-invoice-number]")).toHaveCount(1);
      await expect(page.locator(".payment-reference, .payment-correction")).toHaveCount(0);
      await expect(warning.getByRole("button")).toHaveCount(0);
      expect(await current()).toMatchObject({ transfer_reference: updated, verification_status: "paid" });
    }
  });
}

async function cartAdditionFixture(request: APIRequestContext) {
  const buyer = setup<string>("token", email("other"));
  const headers = scoped(buyer);
  const staff = scoped(setup<string>("token", email("manager")));
  const units = async () => {
    const result = await request.get(apiBase + "/Cartuser", { headers });
    expect(result.status()).toBe(200);
    return (await result.json()).data.total_quantity as number;
  };
  const clear = async () => {
    if (await units()) expect((await request.delete(apiBase + "/Cartuser", { headers })).status()).toBe(200);
  };
  const price = async (value: string) => {
    const result = await request.put(apiBase + "/updateVariant/" + fixture.variant, { headers: staff, data: { price: value } });
    expect(result.status()).toBe(200);
  };
  await clear();
  return { buyer, staff, units, clear, price, details: shop + "/products/" + fixture.product + branch + "&variant=" + fixture.variant };
}

test("branch stock governs additions, one-unit edits and explicit shortage correction", async ({ page, context, request }, info) => {
  const { buyer, staff, units, clear, details } = await cartAdditionFixture(request);
  const inventory = apiBase + "/Admininventory";
  const lookup = await request.get(inventory, { headers: staff, params: { "filter[product_variant_id]": fixture.variant } });
  expect(lookup.status()).toBe(200);
  const [record] = (await lookup.json()).data;
  expect(record.productvariant.product_variant_id).toBe(fixture.variant);
  const setStock = async (quantity: number) => {
    const result = await request.put(inventory + "/" + record.id, { headers: staff, data: { quantity } });
    expect(result.status()).toBe(200);
  };
  await context.addCookies([{ name: "shop_customer", value: buyer, domain: "127.0.0.1", path: "/", httpOnly: true }]);
  const add = page.locator(".pd-form > .pd-add");
  const increase = page.getByRole("button", { name: "Increase quantity" });
  const decrease = page.getByRole("button", { name: "Decrease quantity" });
  const count = page.locator(".cart-count:visible");
  const input = page.locator(".cart-item-controls input");
  try {
    await setStock(20);
    await page.goto(details);
    for (let i = 1; i < 13; ++i) await increase.click();
    await expect(page.locator(".pd-quantity output")).toHaveText("13");
    await add.click();
    await expect(count).toHaveText("13");
    await page.goto(shop + "/cart" + branch);
    await decrease.click();
    await expect(input).toHaveValue("12");
    await expect(count).toHaveText("12");
    expect(await units()).toBe(12);
    await page.screenshot({ path: info.outputPath("cart-12.png"), fullPage: true, animations: "disabled" });
    await page.goto(details);
    for (let i = 1; i < 8; ++i) await increase.click();
    await expect(page.locator(".pd-quantity output")).toHaveText("8");
    await expect(increase).toBeDisabled();
    await add.click();
    await expect(count).toHaveText("20");
    await expect(add).toBeDisabled();
    await page.goto(shop + branch + "&q=Desk+Lamp");
    await expect(page.locator(".market-card .add-form button").first()).toBeDisabled();
    await page.goto(shop + "/cart" + branch);
    await expect(input).toHaveValue("20");
    await setStock(9);
    await decrease.click();
    await expect(page.locator(".cart-line .basket-warning")).toContainText("Reduce the quantity to 9");
    await expect(input).toHaveValue("20");
    await expect(page.locator(".basket-summary button")).toBeDisabled();
    expect(await units()).toBe(20);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: info.outputPath("cart-shortage.png"), fullPage: true, animations: "disabled" });
    await decrease.click();
    await expect(input).toHaveValue("19");
    await decrease.click();
    await expect(input).toHaveValue("18");
    expect(await units()).toBe(20);
    await input.fill("9");
    await expect(count).toHaveText("9");
    expect(await units()).toBe(9);
    await clear();
    await page.goto(details);
    await expect(add).toBeEnabled();
    await setStock(0);
    await add.click();
    await expect(page.locator(".pd-feedback")).toContainText("no longer available");
    await expect(add).toBeDisabled();
    expect(await units()).toBe(0);
  } finally {
    await setStock(record.quantity);
    await clear();
  }
});

test("price review protects cards in SYP and details in USD before retry", async ({ page, context, baseURL, request }, info) => {
  const { buyer, units, clear, price, details } = await cartAdditionFixture(request);
  await context.addCookies([{ name: "shop_customer", value: buyer, domain: "127.0.0.1", path: "/", httpOnly: true }]);
  try {
    await page.goto(details);
    const add = page.locator(".pd-form > .pd-add");
    await expect(page.locator(".pd-price")).toHaveText(["12.50 USD", "12.50 USD"]);
    await price("15.00");
    await add.click();
    await expect(page.locator(".pd-feedback")).toContainText("price or currency changed");
    await expect(page.locator(".pd-price")).toHaveText(["15.00 USD", "15.00 USD"]);
    expect(await units()).toBe(0);
    await page.screenshot({ path: info.outputPath("review-usd.png"), fullPage: true, animations: "disabled" });
    await add.click();
    await expect(page.locator(".pd-in-cart")).toContainText("1");
    expect(await units()).toBe(1);
    await context.addCookies([{ name: "ecommerce-shop-locale", value: "ar", url: baseURL! }]);
    await page.evaluate(() => localStorage.setItem("ecommerce-shop-theme", "dark"));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(shop + "?branch=main&currency=SYP&q=Desk+Lamp");
    const card = page.locator(".market-card").filter({ hasText: "Fixture Desk Lamp" }).first();
    const label = card.locator(".market-price");
    await expect(label).toContainText("SYP");
    const before = await label.innerText();
    await price("12.50");
    await card.locator(".add-form button").click();
    await expect(card.getByRole("alert")).toContainText("راجع السعر الحالي");
    await expect(label).not.toHaveText(before);
    expect(await units()).toBe(1);
    await card.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("review-syp.png"), animations: "disabled" });
    await card.locator(".add-form button").click();
    await expect(page).toHaveURL(/\/cart\?.*currency=SYP/);
    await expect(page.locator(".cart-count:visible")).toHaveText("2");
    expect(await units()).toBe(2);
  } finally {
    await price("12.50");
    await clear();
  }
});

test("Buy again rechecks price against an existing cart line before adding one unit", async ({ page, context, request }) => {
  const buyer = setup<string>("token", email("customer"));
  const headers = scoped(buyer);
  const staff = scoped(setup<string>("token", email("manager")));
  const cashier = scoped(setup<string>("token", email("cashier")));
  const price = async (value: string) => {
    expect((await request.put(apiBase + "/updateVariant/" + fixture.variant, { headers: staff, data: { price: value } })).status()).toBe(200);
  };
  const cash = await apiOrder(request, buyer, fixture.cash);
  expect((await request.patch(apiBase + "/payments/" + cash.paymentId + "/confirm", {
    headers: cashier, data: { amount: cash.total, currency_code: "USD" },
  })).status()).toBe(200);
  try {
    const added = await request.post(apiBase + "/Cartuser", { headers, data: { product_variant_id: fixture.variant, quantity: 11 } });
    expect(added.status()).toBe(201);
    await context.addCookies([{ name: "shop_customer", value: buyer, domain: "127.0.0.1", path: "/", httpOnly: true }]);
    await page.goto(shop + "/account" + branch);
    const item = page.locator(".account-buy-again li").filter({ hasText: "Fixture Desk Lamp" });
    await expect(item).toContainText("12.50 USD");
    await price("14.00");
    await item.locator(".add-form button").click();
    await expect(item.getByRole("alert")).toContainText("price or currency changed");
    await expect(item).toContainText("14.00 USD");
    await expect(page.locator(".cart-count:visible")).toHaveText("11");
    await item.locator(".add-form button").click();
    await expect(page).toHaveURL(/\/cart\?/);
    await expect(page.locator(".cart-count:visible")).toHaveText("12");
    await expect(page.locator(".cart-item-controls input")).toHaveValue("12");
    await expect(page.locator(".cart-total:visible")).toContainText("168.00 USD");
  } finally {
    await price("12.50");
    await request.delete(apiBase + "/Cartuser", { headers });
  }
});

test("guest price review rejects changes while signing in without duplicating an existing line", async ({ page, context, request }) => {
  const { buyer, units, clear, price, details } = await cartAdditionFixture(request);
  try {
    const result = await request.post(apiBase + "/Cartuser", {
      headers: scoped(buyer), data: { product_variant_id: fixture.variant, quantity: 11 },
    });
    expect(result.status()).toBe(201);
    await page.goto(details);
    await page.locator(".pd-form > .pd-add").click();
    await expect(page.locator(".selection-price")).toContainText("12.50 USD");
    await price("13.50");
    await page.getByLabel("Email address", { exact: true }).fill(email("other"));
    await page.locator('input[name="password"]').fill(password);
    await page.locator("form.auth-form button.primary").click();
    await expect(page.locator(".selection-issue")).toContainText("price or currency changed");
    await expect(page.locator(".pd-price")).toHaveText(["13.50 USD", "13.50 USD"]);
    expect((await context.cookies()).some(c => c.name === "shop_pending_item")).toBe(false);
    expect(await units()).toBe(11);
    await page.locator(".pd-form > .pd-add").click();
    await expect(page.locator(".pd-in-cart")).toContainText("12");
    await page.reload();
    expect(await units()).toBe(12);
  } finally {
    await price("12.50");
    await clear();
  }
});

test("guest selection is resumed once after sign-in in the same branch", async ({ page, context, request }) => {
  const headers = scoped(setup<string>("token", email("other")));
  const cart = async () => (await (await request.get(apiBase + "/Cartuser", { headers })).json()).data;
  if ((await cart()).total_quantity > 0) await request.delete(apiBase + "/Cartuser", { headers });
  try {
    await page.goto(shop + "/products/" + fixture.product + branch + "&variant=" + fixture.variant);
    await expect(page.locator(".guest-account summary")).toBeVisible();
    await page.getByRole("button", { name: "Increase quantity" }).click();
    await page.locator(".pd-form > .pd-add").click();
    await expect(page).toHaveURL(/\/login\?add=1/);
    await expect(page.locator(".access-selection")).toContainText("Fixture Desk Lamp");
    await expect(page.locator(".selection-price")).toContainText("Quantity 2");
    await expect(page.locator(".selection-price")).toContainText("12.50 USD");
    await expect(page.locator(".access-selection")).toContainText("30 minutes");
    expect((await context.cookies()).find(c => c.name === "shop_pending_item")?.httpOnly).toBe(true);
    expect((await cart()).total_quantity).toBe(0);
    await page.getByLabel("Email address", { exact: true }).fill(email("other"));
    await page.locator('input[name="password"]').fill(password);
    await page.locator("form.auth-form button.primary").click();
    await expect(page).toHaveURL(url => url.pathname === shop + "/products/" + fixture.product
      && url.searchParams.get("branch") === "main" && url.searchParams.get("currency") === "USD"
      && url.searchParams.get("variant") === String(fixture.variant));
    await expect(page.locator(".pd-in-cart")).toContainText("2");
    await page.reload();
    expect((await cart()).total_quantity).toBe(2);
    expect((await context.cookies()).some(c => c.name === "shop_pending_item")).toBe(false);
  } finally {
    await request.delete(apiBase + "/Cartuser", { headers });
  }
});

test("real owner password change differs from an authorized reset of another account", async ({ page, context, request }) => {
  const owner = await token(request, "owner");
  // This assertion exercises authorization. Other scenarios already exercise customer login with its rate limit.
  const customer = setup<string>("token", email("customer"));
  expect((await request.put(apiBase + "/userAdmin/" + fixture.other, {
    headers: scoped(customer), data: { password: "RejectedFixture-87!", password_confirmation: "RejectedFixture-87!" },
  })).status()).toBe(403);
  expect((await request.put(apiBase + "/userAdmin/" + fixture.other, {
    headers: scoped(owner), data: { password: "OwnerResetFixture-87!", password_confirmation: "OwnerResetFixture-87!" },
  })).status()).toBe(200);
  await login(page, "owner");
  await expect(page).toHaveURL(/\/panel\/owner/);
  await page.goto("/panel/owner/account");
  const form = page.locator("form:visible").filter({ has: page.locator('[name="current_password"]') });
  await form.locator('[name="current_password"]').fill(password);
  await form.locator('[name="password"]').fill("OwnerChangedFixture-44!");
  await form.locator('[name="password_confirmation"]').fill("OwnerChangedFixture-44!");
  await form.getByRole("button", { name: "Change password" }).click();
  await expect(page).toHaveURL(/\/login\?password=reset/);
  expect((await context.cookies()).some(({ name }) => name === "store_owner_session")).toBe(false);
  expect((await request.get(apiBase + "/admin/owner-session", { headers: scoped(owner) })).status()).toBe(401);
  await login(page, "owner", "OwnerChangedFixture-44!");
  await expect(page).toHaveURL(/\/panel\/owner/);
});
