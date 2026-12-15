import { execFileSync } from "node:child_process";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const fixtureControl = "http://127.0.0.1:8192/__fixture";
const api = process.env.E2E_BACKEND_URL!;
const shop = "/shop/default";
const scope = { "X-Store": "default", "X-Branch": "main", "X-Currency": "USD", Accept: "application/json" };
let fixture: Record<string, number>;
test.beforeAll(() => {
  fixture = JSON.parse(execFileSync(process.env.E2E_PHP_BIN ?? "php", [path.resolve("tests/fixtures/laravel.php"), "seed"], {
    encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 30_000,
  }));
});
test.beforeEach(async ({ context, baseURL, request }) => {
  await context.addCookies([{ name: "ecommerce-shop-locale", value: "en", url: baseURL! }]);
  await request.post(fixtureControl + "?mode=healthy");
});
test.afterEach(async ({ request }) => { await request.post(fixtureControl + "?mode=healthy"); });

async function credentials(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email address", { exact: true }).fill("customer@frontend-fixture.test");
  await page.locator('input[name="password"]:visible').fill("FrontendFixture-32!");
}

test("injected 503 preserves the browser session and hides upstream diagnostics", async ({ page, request, context }) => {
  await credentials(page);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/shop/);
  await request.post(fixtureControl + "?mode=read-outage");
  await page.goto(shop + "/account?view=profile");
  await expect(page.getByRole("alert").filter({ hasText: "Couldn't load your profile" })).toBeVisible();
  await expect(page.getByText("Synthetic internal diagnostic")).toHaveCount(0);
  expect((await context.cookies()).some(({ name }) => name === "shop_customer")).toBe(true);
  await request.post(fixtureControl + "?mode=healthy");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Personal information" })).toBeVisible();
  await expect(page.locator('input[name="email"]')).toHaveValue("customer@frontend-fixture.test");
});

test("injected Retry-After disables login until the actual retry window ends", async ({ page, request, context }) => {
  await request.post(fixtureControl + "?mode=login-limited");
  await credentials(page);
  const submit = page.getByRole("button", { name: "Sign in", exact: true });
  await submit.click();
  await expect(page.getByRole("alert").filter({ hasText: "Too many attempts" })).toBeVisible();
  await expect(submit).toBeDisabled();
  await expect(submit).toBeEnabled();
  expect((await context.cookies()).some(({ name }) => name === "shop_customer")).toBe(false);
});

test("injected checkout timeout does not retry an order that Laravel already created", async ({ page, request }) => {
  const login = await request.post(api + "/login", { data: {
    email: "customer@frontend-fixture.test", password: "FrontendFixture-32!", audience: "workspace",
  } });
  expect(login.status()).toBe(200);
  const headers = { ...scope, Authorization: "Bearer " + (await login.json()).Token };
  const cart = await request.get(api + "/Cartuser", { headers });
  if ((await cart.json()).data.total_quantity > 0) await request.delete(api + "/Cartuser", { headers });
  const added = await request.post(api + "/Cartuser", { headers, data: { product_variant_id: fixture.variant, quantity: 2 } });
  expect(added.status()).toBe(201);
  const before = await request.get(api + "/my-orders", { headers });
  const beforeCount = (await before.json()).length;
  await credentials(page);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/shop/);
  await page.goto(shop + "/checkout?branch=main&currency=USD&payment=" + fixture.cash);
  await page.getByRole("button", { name: "Calculate total" }).click();
  await expect(page.locator("[data-checkout-total]")).toBeVisible();
  await request.post(fixtureControl + "?mode=checkout-timeout");
  await page.getByRole("button", { name: "Place order" }).click();
  await expect(page.getByText("The order may have been created.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Calculate total" })).toBeDisabled();
  const result = await request.get(fixtureControl);
  expect((await result.json()).checkoutAttempts).toBe(1);
  const orders = await request.get(api + "/my-orders", { headers });
  expect((await orders.json()).length).toBe(beforeCount + 1);
});

test("payment status and history recover from outages without claiming success or an empty ledger", async ({ page, request }) => {
  await credentials(page);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/shop/);
  const customer = JSON.parse(execFileSync(process.env.E2E_PHP_BIN ?? "php", [
    path.resolve("tests/fixtures/laravel.php"), "token", "customer@frontend-fixture.test",
  ], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 30_000 }));
  const headers = { ...scope, Authorization: "Bearer " + customer };
  const cart = await request.get(api + "/Cartuser", { headers });
  if ((await cart.json()).data.total_quantity > 0) await request.delete(api + "/Cartuser", { headers });
  const add = await request.post(api + "/Cartuser", { headers, data: { product_variant_id: fixture.variant, quantity: 1 } });
  expect([200, 201]).toContain(add.status());
  const order = await request.post(api + "/sham-cash/checkout", { headers,
    data: { address_id: fixture.address, shipping_method_id: fixture.shipping } });
  expect(order.status()).toBe(200);
  const id = (await order.json()).order.id;
  await page.goto(shop + "/orders/" + id + "?branch=main");
  await expect(page.locator("[data-payment-status]")).toHaveText("Awaiting payment");
  await request.post(fixtureControl + "?mode=payment-outage");
  await page.getByRole("button", { name: "Refresh payment status" }).click();
  await expect(page.getByText(/Update failed/)).toBeVisible();
  await expect(page.locator("[data-confirmed]")).toHaveText("0.00 USD");
  await page.goto(shop + "/account?branch=main&view=payments");
  await expect(page.getByText("Payments could not be loaded.")).toBeVisible();
  await expect(page.getByText("No payments yet.")).toHaveCount(0);
  await request.post(fixtureControl + "?mode=healthy");
  await page.getByRole("button", { name: /Retry|Try again/ }).click();
  await expect(page.getByRole("link", { name: "View order #" + id, exact: true })).toBeVisible();
});
