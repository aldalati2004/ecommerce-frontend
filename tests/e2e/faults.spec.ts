import { execFileSync } from "node:child_process";
import path from "node:path";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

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
  await fillCredentials(page);
}

async function fillCredentials(page: Page, user = "customer") {
  await page.getByLabel("Email address", { exact: true }).fill(user + "@frontend-fixture.test");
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

async function shamOrder(request: APIRequestContext) {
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
  return { id, headers, customer };
}

for (const { changed, failure } of [
  { changed: false, failure: "revision" },
  { changed: false, failure: "details" },
  { changed: true, failure: "details" },
]) {
  test("Sham Cash draft survives failed " + failure + " and checks the " + (changed ? "changed" : "same") + " reference",
    async ({ page, request, context }) => {
      const { id, headers, customer } = await shamOrder(request);
      await context.addCookies([{ name: "shop_customer", value: customer, domain: "127.0.0.1", path: "/", httpOnly: true }]);
      const endpoint = api + "/my-orders/" + id + "/sham-cash";
      const original = "ORIGINAL-" + id;
      const draft = "DRAFT-" + id;
      const latest = "LATEST-" + id;
      const setReference = async (value: string, previous: string | null) => {
        expect((await request.post(endpoint + "/reference", {
          headers, data: { transfer_reference: value, expected_transfer_reference: previous },
        })).status()).toBe(200);
      };
      await setReference(original, null);
      await page.goto(shop + "/orders/" + id + "?branch=main");
      await page.locator(".payment-correction summary").click();
      const input = page.locator(".payment-reference input");
      const submit = page.locator(".payment-reference button[type=submit]");
      const conflict = page.locator("[data-reference-conflict]");
      await input.fill(draft);

      // The revision check itself can fail, or it can succeed before the server render fails.
      const outage = () => request.post(fixtureControl + "?mode=payment-outage");
      if (failure === "details") {
        await page.route("**/orders/" + id + "?*", async route => {
          if (route.request().method() === "GET" && route.request().headers().rsc) await outage();
          await route.continue();
        });
      } else {
        await outage();
      }
      await page.locator(".payment-refresh").click();
      const error = page.getByText(failure === "details" ? /Couldn't load the details/ : /Update failed/);
      await expect(error).toBeVisible();
      await expect(conflict).toHaveCount(0);
      await expect(input).toHaveValue(draft);
      await expect(submit).toBeDisabled();
      if (failure === "details") await page.unroute("**/orders/" + id + "?*");
      if (changed) await setReference(latest, original);
      await request.post(fixtureControl + "?mode=healthy");
      await page.evaluate(() => window.dispatchEvent(new Event("online")));
      await expect(error).toHaveCount(0);
      if (changed) {
        await expect(conflict).toContainText("Your edit was not saved");
        await expect(page.locator(".payment-finances")).toContainText(latest);
        await expect(submit).toHaveCount(0);
      } else {
        await expect(submit).toBeEnabled();
        await expect(input).toHaveValue(draft);
        await expect(conflict).toHaveCount(0);
      }
      expect((await (await request.get(endpoint, { headers })).json()).transfer_reference).toBe(changed ? latest : original);
      if (!changed) {
        await submit.click();
        await expect(page.locator(".payment-finances")).toContainText(draft);
      }
    });
}

async function openDraft(page: Page, request: APIRequestContext, currency?: string) {
  const { id, headers, customer } = await shamOrder(request);
  const path = shop + "/orders/" + id + "?branch=main" + (currency ? "&currency=" + currency : "");
  const endpoint = api + "/my-orders/" + id + "/sham-cash";
  const original = "BEFORE-" + id;
  const draft = "EDIT-" + id;
  const attempts = async () => (await (await request.get(fixtureControl + "?order=" + id)).json()).referenceAttempts;
  const mode = async (value: string) => {
    expect((await request.post(fixtureControl + "?mode=" + value)).ok()).toBe(true);
  };
  const online = () => page.evaluate(() => window.dispatchEvent(new Event("online")));
  const setReference = async (value: string, previous: string | null) => {
    expect((await request.post(endpoint + "/reference", {
      headers, data: { transfer_reference: value, expected_transfer_reference: previous },
    })).status()).toBe(200);
  };
  // Fixture writes use Laravel directly. The proxy counts only real frontend submissions.
  await setReference(original, null);
  await page.context().addCookies([{ name: "shop_customer", value: customer, domain: "127.0.0.1", path: "/", httpOnly: true }]);
  await page.goto(path);
  await page.locator(".payment-correction summary").click();
  const input = page.locator(".payment-reference input");
  await input.fill(draft);
  return { id, path, endpoint, headers, original, draft, input, attempts, mode, online, setReference,
    submit: page.locator(".payment-reference button[type=submit]"), refresh: page.locator(".payment-refresh") };
}

async function uncertainEdit(page: Page, request: APIRequestContext, fault: "lost-reply" | "not-sent" | "delayed" | "held-reply", currency?: string) {
  const edit = await openDraft(page, request, currency);
  let browserSubmissions = 0;
  let releaseReply!: () => void;
  const held = new Promise<void>(resolve => { releaseReply = resolve; });
  const rejected: string[] = [];
  page.on("pageerror", error => rejected.push(error.message));
  await page.route("**/orders/" + edit.id + "?*", async route => {
    const req = route.request();
    if (req.method() !== "POST" || !req.headers()["next-action"] || !req.postData()?.includes(edit.draft)) {
      return route.continue();
    }
    browserSubmissions++;
    if (browserSubmissions > 1 || fault === "delayed") return route.continue();
    if (fault === "lost-reply" || fault === "held-reply") {
      const saved = await route.fetch();
      expect(saved.ok()).toBe(true);
      if (fault === "held-reply") {
        await held;
        return route.fulfill({ response: saved });
      }
    }
    return route.abort("connectionreset");
  });
  const counts = async (expectedStatuses?: number[]) => {
    const { referenceAttempts, referenceForwards, referenceStatuses } = await (await request.get(fixtureControl + "?order=" + edit.id)).json();
    expect(referenceStatuses).toEqual(expectedStatuses ?? (referenceForwards ? [200] : []));
    return { browser: browserSubmissions, proxy: referenceAttempts, laravel: referenceForwards };
  };
  const status = async () => (await request.get(edit.endpoint, { headers: edit.headers })).json();
  const uncertain = page.locator("[data-reference-uncertain]");
  const recheck = page.getByRole("button", { name: "Check saved reference", exact: true });
  const retry = page.getByRole("button", { name: "Retry saving this reference", exact: true });
  if (fault === "delayed") await edit.mode("reference-delay");
  await edit.submit.click();
  await expect(uncertain).toBeVisible({ timeout: fault === "delayed" || fault === "held-reply" ? 22000 : 6000 });
  await expect(edit.input).toHaveValue(edit.draft);
  await expect(edit.input).toHaveAttribute("readonly", "");
  await expect(recheck).toBeVisible();
  await expect(retry).toHaveCount(0);
  expect(rejected).toEqual([]);
  return { ...edit, uncertain, recheck, retry, counts, status, releaseReply };
}

for (const newer of [false, true]) {
  test("Sham Cash uncertain: expired session " + (newer ? "preserves a newer login" : "stops reads and returns to the order"),
    async ({ page, context, request }) => {
      const expired = JSON.parse(execFileSync(process.env.E2E_PHP_BIN ?? "php", [
        path.resolve("tests/fixtures/laravel.php"), "token", "customer@frontend-fixture.test", "expired",
      ], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 30_000 }));
      const codes: number[] = [];
      page.on("response", response => {
        if (response.url().includes("/reference-status?")) codes.push(response.status());
      });
      let release!: () => void;
      const gate = new Promise<void>(resolve => { release = resolve; });
      await page.route("**/shop/session-expired?*", async route => {
        await gate;
        await route.continue();
      });
      const edit = await uncertainEdit(page, request, newer ? "not-sent" : "lost-reply", "SYP");
      const customerSession = async () => (await context.cookies()).find(c => c.name === "shop_customer")?.value;
      let newSession: string | undefined;
      try {
        // Observe the outgoing page before navigation starts. Playwright waits for a pending
        // navigation to finish before it can make a new evaluation on that page.
        let hidden = false;
        await page.exposeFunction("accountHidden", () => { hidden = true; });
        await page.evaluate(original => {
          const observer = new MutationObserver(() => {
            if (document.querySelector(".customer-order-detail, [data-reference-uncertain], .payment-reference")
              || document.body.innerText.includes(original)) return;
            observer.disconnect();
            window.dispatchEvent(new Event("online"));
            void (window as typeof window & { accountHidden(): Promise<void> }).accountHidden();
          });
          observer.observe(document.body, { childList: true, subtree: true });
        }, edit.original);
        await context.addCookies([{ name: "shop_customer", value: expired, domain: "127.0.0.1", path: "/", httpOnly: true }]);
        const cleanup = page.waitForRequest("**/shop/session-expired?*");
        await edit.recheck.click();
        await cleanup;
        await expect.poll(() => hidden).toBe(true);
        if (newer) {
          const other = await context.newPage();
          await other.goto("/login");
          await fillCredentials(other, "other");
          await other.getByRole("button", { name: "Sign in", exact: true }).click();
          await expect(other).toHaveURL(/\/shop/);
          newSession = await customerSession();
          expect(!!newSession && newSession !== expired).toBe(true);
        } else {
          // Stay on the old document beyond the 4s outage retry, with cleanup still in flight.
          await page.waitForTimeout(4500);
        }
        expect(codes).toEqual([401]);
      } finally {
        release();
      }
      await expect(page).toHaveURL(/\/login\?/);
      const params = new URL(page.url()).searchParams;
      const back = shop + "/orders/" + edit.id + "?currency=SYP&branch=main";
      expect(params.get("continue")).toBe(back);
      await expect(page.locator("body")).not.toContainText(edit.draft);
      if (newer) {
        expect(await customerSession() === newSession).toBe(true);
        expect(params.has("expired")).toBe(false);
        await page.goto(shop + "/account?branch=main&view=profile");
        await expect(page.locator('input[name="email"]')).toHaveValue("other@frontend-fixture.test");
        await expect(page.locator(".payment-reference, [data-reference-uncertain]")).toHaveCount(0);
      } else {
        expect(params.get("expired")).toBe("1");
        expect(!!await customerSession()).toBe(false);
        await fillCredentials(page);
        await page.getByRole("button", { name: "Sign in", exact: true }).click();
        await expect(page).toHaveURL(back);
        await expect(page.locator(".payment-finances")).toContainText(edit.draft);
        await expect(edit.input).toHaveValue("");
        await expect(edit.uncertain).toHaveCount(0);
      }
      expect(codes).toEqual([401]);
      const writes = newer ? 0 : 1;
      expect(await edit.counts()).toEqual({ browser: 1, proxy: writes, laravel: writes });
    });
}

test("Sham Cash uncertain: forbidden and limited reads do not expire the session or resend", async ({ page, request, context }) => {
  let reads = 0;
  await page.route("**/reference-status?*", route => {
    reads++;
    if (reads === 1) return route.fulfill({ status: 403 });
    if (reads === 2) return route.fulfill({ status: 429, headers: { "Retry-After": "3" } });
    return route.continue();
  });
  const edit = await uncertainEdit(page, request, "lost-reply");
  await edit.recheck.click();
  await expect(page.getByText(/do not have permission/)).toBeVisible();
  await expect(edit.input).toHaveValue(edit.draft);
  await edit.recheck.click();
  await expect(page.getByText("Wait before retrying.")).toBeVisible();
  await expect(edit.recheck).toBeDisabled();
  await edit.online();
  await expect(edit.recheck).toBeEnabled();
  expect(reads).toBe(2);
  await edit.recheck.click();
  await expect(page.locator(".payment-finances")).toContainText(edit.draft);
  await expect(edit.uncertain).toHaveCount(0);
  expect((await context.cookies()).some(c => c.name === "shop_customer")).toBe(true);
  expect(await edit.counts()).toEqual({ browser: 1, proxy: 1, laravel: 1 });
});

test("Sham Cash uncertain: lost browser reply after saving resolves without online or a second POST", async ({ page, request }) => {
  const edit = await uncertainEdit(page, request, "lost-reply");
  await expect(edit.uncertain).toHaveCount(0);
  await expect(page.locator(".payment-finances")).toContainText(edit.draft);
  await expect(page.locator("[data-reference-conflict]")).toHaveCount(0);
  await expect(page.locator(".payment-correction")).not.toHaveAttribute("open", "");
  expect(await edit.status()).toMatchObject({ transfer_reference: edit.draft, verification_status: "awaiting_verification", invoice: null });
  expect(await edit.counts()).toEqual({ browser: 1, proxy: 1, laravel: 1 });
});

test("Sham Cash uncertain: request never arrived, only an explicit guarded retry can write", async ({ page, request }) => {
  const edit = await uncertainEdit(page, request, "not-sent");
  await edit.recheck.click();
  await expect(edit.recheck).toBeEnabled();
  await expect(edit.retry).toHaveCount(0);
  await expect(edit.retry).toBeEnabled({ timeout: 20000 });
  expect(await edit.counts()).toEqual({ browser: 1, proxy: 0, laravel: 0 });
  expect((await edit.status()).transfer_reference).toBe(edit.original);
  await edit.retry.click();
  await expect(page.locator(".payment-finances")).toContainText(edit.draft);
  await expect(edit.uncertain).toHaveCount(0);
  expect(await edit.counts()).toEqual({ browser: 2, proxy: 1, laravel: 1 });
});

test("Sham Cash uncertain: a hanging browser response has a deadline and a late success cannot replace a newer number", async ({ page, request }) => {
  const edit = await uncertainEdit(page, request, "held-reply");
  const latest = "NEWER-" + edit.id;
  try {
    await edit.setReference(latest, edit.draft);
    const fresh = page.waitForResponse(response => response.url().includes("/reference-status?"));
    await edit.recheck.click();
    const probe = await fresh;
    expect(probe.request().method()).toBe("GET");
    expect(probe.headers()["cache-control"]).toContain("no-store");
    expect(await probe.json()).toMatchObject({ reference: latest });
  } finally {
    edit.releaseReply();
  }
  await expect(page.locator("[data-reference-conflict]")).toBeVisible();
  await expect(page.locator(".payment-finances")).toContainText(latest);
  expect(await edit.counts()).toEqual({ browser: 1, proxy: 1, laravel: 1 });
});

test("Sham Cash uncertain: a manual retry preserves the baseline and respects Laravel 409", async ({ page, request }) => {
  const edit = await uncertainEdit(page, request, "not-sent");
  await expect(edit.retry).toBeEnabled();
  const latest = "FRESH-" + edit.id;
  await edit.setReference(latest, edit.original);
  await edit.retry.click();
  await expect(page.locator("[data-reference-conflict]")).toBeVisible();
  await expect(page.locator(".payment-finances")).toContainText(latest);
  expect(await edit.counts([409])).toEqual({ browser: 2, proxy: 1, laravel: 1 });
});

test("Sham Cash uncertain: early original read does not race a delayed save", async ({ page, request }) => {
  const edit = await uncertainEdit(page, request, "delayed");
  await edit.recheck.click();
  await expect(edit.recheck).toBeEnabled();
  await expect(edit.retry).toHaveCount(0);
  expect((await edit.status()).transfer_reference).toBe(edit.original);
  expect(await edit.counts()).toEqual({ browser: 1, proxy: 1, laravel: 0 });
  await edit.mode("healthy");
  await expect.poll(async () => (await edit.status()).transfer_reference).toBe(edit.draft);
  await edit.recheck.click();
  await expect(page.locator(".payment-finances")).toContainText(edit.draft);
  await expect(edit.uncertain).toHaveCount(0);
  await expect(page.locator("[data-reference-conflict]")).toHaveCount(0);
  expect(await edit.counts()).toEqual({ browser: 1, proxy: 1, laravel: 1 });
});

test("Sham Cash uncertain: failed reads keep the draft, recovery polls without an online event", async ({ page, request }) => {
  const edit = await uncertainEdit(page, request, "lost-reply");
  await edit.mode("payment-outage");
  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  await page.route("**/reference-status?*", route => route.abort("connectionreset"), { times: 1 });
  for (let i = 0; i < 3; i++) {
    await edit.recheck.click();
    await expect(edit.recheck).toBeEnabled();
    await expect(page.getByText(/Update failed/)).toBeVisible();
    await expect(edit.input).toHaveValue(edit.draft);
    await expect(edit.retry).toHaveCount(0);
  }
  await edit.mode("healthy");
  await expect(page.locator(".payment-finances")).toContainText(edit.draft);
  await expect(edit.uncertain).toHaveCount(0);
  expect(await edit.counts()).toEqual({ browser: 1, proxy: 1, laravel: 1 });
});

test("Sham Cash uncertain: a different reference wins and requires review", async ({ page, request }) => {
  const edit = await uncertainEdit(page, request, "not-sent");
  const other = JSON.parse(execFileSync(process.env.E2E_PHP_BIN ?? "php", [
    path.resolve("tests/fixtures/laravel.php"), "token", "customer@frontend-fixture.test",
  ], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 30_000 }));
  const latest = "OTHER-" + edit.id;
  expect((await request.post(edit.endpoint + "/reference", {
    headers: { ...scope, Authorization: "Bearer " + other },
    data: { transfer_reference: latest, expected_transfer_reference: edit.original },
  })).status()).toBe(200);
  await edit.recheck.click();
  await expect(page.locator("[data-reference-conflict]")).toBeVisible();
  await expect(page.locator(".payment-finances")).toContainText(latest);
  await expect(edit.retry).toHaveCount(0);
  expect(await edit.counts()).toEqual({ browser: 1, proxy: 0, laravel: 0 });
});

test("Sham Cash uncertain: staff confirmation takes priority over a matching saved reference", async ({ page, request }) => {
  const edit = await uncertainEdit(page, request, "lost-reply");
  await edit.mode("payment-outage");
  const cashier = JSON.parse(execFileSync(process.env.E2E_PHP_BIN ?? "php", [
    path.resolve("tests/fixtures/laravel.php"), "token", "cashier@frontend-fixture.test",
  ], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 30_000 }));
  const { amount, currency_code, payment_id } = await edit.status();
  expect((await request.patch(api + "/payments/" + payment_id + "/confirm", {
    headers: { ...scope, Authorization: "Bearer " + cashier },
    data: { amount, currency_code, transfer_reference: edit.draft },
  })).status()).toBe(200);
  await edit.mode("healthy");
  await edit.recheck.click();
  await expect(page.locator("[data-invoice-number]")).toHaveCount(1);
  await expect(page.locator(".payment-reference,.payment-correction,[data-reference-conflict],[data-reference-uncertain]")).toHaveCount(0);
  expect((await edit.status()).verification_status).toBe("paid");
  expect(await edit.counts()).toEqual({ browser: 1, proxy: 1, laravel: 1 });
});

test("Sham Cash keeps the draft across browser offline cycles and rechecks before enabling submission", async ({ page, request, context }) => {
  const edit = await openDraft(page, request);
  for (const changed of [false, true]) {
    try {
      await context.setOffline(true);
      await expect(edit.submit).toBeDisabled({ timeout: 3000 });
      await expect(edit.input).toHaveValue(edit.draft);
      if (changed) await edit.setReference("NEW-" + edit.id, edit.original);
    } finally {
      await context.setOffline(false);
    }
    if (changed) {
      await expect(page.locator("[data-reference-conflict]")).toBeVisible();
      await expect(page.locator(".payment-finances")).toContainText("NEW-" + edit.id);
    } else {
      await expect(edit.submit).toBeEnabled();
      await expect(edit.input).toHaveValue(edit.draft);
    }
    expect(await edit.attempts()).toBe(0);
  }
});

test("Sham Cash repeated outages including full order loss keep the same draft until one manual submission", async ({ page, request }) => {
  const edit = await openDraft(page, request);
  for (const failure of ["payment-outage", "order-outage", "payment-outage", "order-outage"]) {
    await edit.mode(failure);
    await edit.refresh.click();
    const full = failure === "order-outage";
    await expect(full ? page.locator("main > .empty[role=alert]") : page.getByText(/Update failed/)).toBeVisible();
    if (full) await expect(edit.submit).toHaveCount(0);
    else await expect(edit.submit).toBeDisabled();
    await edit.mode("healthy");
    if (full) await page.getByRole("button", { name: "Try again", exact: true }).click();
    else await edit.online();
    await expect(edit.input).toBeVisible();
    await expect(edit.input).toHaveValue(edit.draft);
    await expect(edit.submit).toBeEnabled();
    await expect(page.locator(".payment-finances")).toContainText(edit.original);
    expect(await edit.attempts()).toBe(0);
  }
  await edit.submit.click();
  await expect(page.locator(".payment-finances")).toContainText(edit.draft);
  await expect(page.locator("[data-reference-conflict]")).toHaveCount(0);
  await expect(page.locator(".payment-correction summary")).toBeVisible();
  expect(await edit.attempts()).toBe(1);
});

// Hold a real server response after Laravel has produced it, without mocking its contents.
async function holdPaymentRead(page: Page, id: number, kind: "revision" | "panel") {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let held = false;
  await page.route("**/orders/" + id + "?*", async route => {
    const req = route.request();
    const match = kind === "panel" ? req.method() === "GET" && req.headers().rsc : req.headers()["next-action"];
    if (!match || held) return route.continue();
    const response = await route.fetch();
    held = true;
    await gate;
    await route.fulfill({ response });
  });
  return { release, ready: () => expect.poll(() => held).toBe(true) };
}

for (const stage of ["revision", "panel"] as const) {
  test("Sham Cash blocks submitting until the " + stage + " response is applied", async ({ page, request }) => {
    const edit = await openDraft(page, request);
    const held = await holdPaymentRead(page, edit.id, stage);
    try {
      await edit.refresh.click();
      await held.ready();
      expect(await edit.submit.isDisabled()).toBe(true);
      await page.locator(".payment-reference").evaluate(form => (form as HTMLFormElement).requestSubmit());
    } finally {
      held.release();
    }
    await expect(edit.submit).toBeEnabled();
    await expect(edit.input).toHaveValue(edit.draft);
    await expect(page.locator(".payment-finances")).toContainText(edit.original);
    expect(await edit.attempts()).toBe(0);
  });
}

test("Sham Cash reconciles a late panel after another tab has received the newer reference", async ({ page, context, request }) => {
  const edit = await openDraft(page, request);
  const held = await holdPaymentRead(page, edit.id, "panel");
  const latest = "LATEST-" + edit.id;
  try {
    await edit.refresh.click();
    await held.ready();
    await edit.setReference(latest, edit.original);
    const other = await context.newPage();
    await other.goto(edit.path);
    await expect(other.locator(".payment-finances")).toContainText(latest);
    await page.bringToFront();
    await edit.online();
  } finally {
    held.release();
  }
  // Recovery must not depend on the next 12-second polling tick.
  await expect(page.locator("[data-reference-conflict]")).toBeVisible({ timeout: 10000 });
  await expect(page.locator(".payment-finances")).toContainText(latest);
  await expect(edit.submit).toHaveCount(0);
  expect(await edit.attempts()).toBe(0);
});

test("Sham Cash closure while the full order is unavailable keeps the staff decision", async ({ page, request }) => {
  const edit = await openDraft(page, request);
  await edit.mode("order-outage");
  await edit.refresh.click();
  await expect(page.locator("main > .empty[role=alert]")).toBeVisible();
  const cashier = JSON.parse(execFileSync(process.env.E2E_PHP_BIN ?? "php", [
    path.resolve("tests/fixtures/laravel.php"), "token", "cashier@frontend-fixture.test",
  ], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 30_000 }));
  const { amount, currency_code, payment_id } = await (await request.get(edit.endpoint, { headers: edit.headers })).json();
  expect((await request.patch(api + "/payments/" + payment_id + "/confirm", {
    headers: { ...scope, Authorization: "Bearer " + cashier },
    data: { amount, currency_code, transfer_reference: edit.original },
  })).status()).toBe(200);
  await edit.mode("healthy");
  await edit.online();
  await expect(page.locator("[data-invoice-number]")).toHaveCount(1);
  await expect(page.locator("[data-reference-conflict]")).toBeVisible();
  await expect(page.locator(".payment-correction, .payment-reference, [data-reference-conflict] button")).toHaveCount(0);
  expect(await edit.attempts()).toBe(0);
});

test("Sham Cash drafts do not cross orders", async ({ page, request }) => {
  const edit = await openDraft(page, request);
  const other = await shamOrder(request);
  await page.locator("main").getByRole("link", { name: "My orders", exact: true }).click();
  await page.locator(".order-list a").filter({ hasText: "Order #" + other.id }).first().click();
  await expect(page).toHaveURL(new RegExp("/orders/" + other.id + "(?:\\?|$)"));
  const active = page.locator("main:visible .order-payment");
  await expect(active.locator(".payment-reference input")).toHaveValue("");
  await expect(active.locator(".payment-finances")).not.toContainText(edit.original);
  expect(await edit.attempts()).toBe(0);
});

test("payment status and history recover from outages without claiming success or an empty ledger", async ({ page, request }) => {
  await credentials(page);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/shop/);
  const { id } = await shamOrder(request);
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
