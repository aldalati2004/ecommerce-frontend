import { afterEach, expect, it, vi } from "vitest";
import { lineSnapshot } from "@/features/cart/state";
import { checkoutAction } from "@/features/checkout/actions";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "fixture" }) }) }));
vi.mock("@/shared/i18n/current-locale", () => ({ getShopLocale: async () => "en" }));
afterEach(() => vi.unstubAllGlobals());

const scope = { store: "default", branch: "main" };
const address = { id: 1, address_line: "Street", country: "Syria", city: "Damascus", postal_code: "1234" };
const money = { amount: "20.00", currency: "USD", formatted: "20.00 USD" };
const row = {
  id: 1, quantity: 1, issues: [], max_quantity: 8, unit_price: money, line_total: money,
  product: { id: 2, name: "Lamp", image_url: null },
  variant: { id: 3, sku: "BLUE", options: [], stock: { in_stock: true, low_stock: false } },
};
const cart = { items: [row], currency: "USD", total_quantity: 1, cart_token: "a".repeat(64), summary: { total: money } };
const updated = { ...cart, cart_token: "b".repeat(64), items: [{ ...row, variant: { ...row.variant, sku: "RED" } }] };
const visible = { lines: lineSnapshot([row]), currency: "USD", quantity: 1 };
const quote = {
  shipping: "5.00", total: "25.00", currency_code: "USD", cart_token: cart.cart_token,
  reviewed_address: address, address_token: "c".repeat(64),
};
const method = { code: "cash", name: "Cash", id: 1 };
function form(intent: string) {
  const data = new FormData();
  for (const key of ["address_id", "shipping_method_id", "payment_method_id"]) data.set(key, "1");
  data.set("currency", "USD");
  data.set("intent", intent);
  return data;
}

it("discards a quote for a different cart even when the reviewed amount is unchanged", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(Response.json(method)).mockResolvedValueOnce(Response.json({ data: cart }))
    .mockResolvedValueOnce(Response.json({ ...quote, cart_token: updated.cart_token }))
    .mockResolvedValueOnce(Response.json({ data: updated }));
  vi.stubGlobal("fetch", fetch);
  const result = await checkoutAction(scope, address, visible, {}, form("review"));
  expect(result.reviewed).toBeUndefined();
  expect(result.refreshedCart?.items[0].variant?.sku).toBe("RED");
  expect(result.error).toContain("Your cart has changed");
  expect(fetch).toHaveBeenCalledTimes(4);
});

it("passes the reviewed tokens and refreshes after a change between the final read and the POST", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(Response.json(method)).mockResolvedValueOnce(Response.json({ data: cart }))
    .mockResolvedValueOnce(Response.json(quote)).mockResolvedValueOnce(Response.json(method))
    .mockResolvedValueOnce(Response.json({ data: cart }))
    .mockResolvedValueOnce(Response.json({ errors: { expected_cart_token: ["Changed"] } }, { status: 422 }))
    .mockResolvedValueOnce(Response.json({ data: updated }));
  vi.stubGlobal("fetch", fetch);
  const previous = await checkoutAction(scope, address, visible, {}, form("review"));
  expect(previous.reviewed?.quote).toEqual(quote);
  const result = await checkoutAction(scope, address, visible, previous, form("place"));
  expect(fetch.mock.calls[5][0]).toMatch(/\/saleOrder$/);
  expect(JSON.parse(fetch.mock.calls[5][1].body)).toMatchObject({
    expected_cart_token: cart.cart_token, expected_total: quote.total,
    expected_address_token: quote.address_token, expected_currency: "USD",
  });
  expect(result.reviewed).toBeUndefined();
  expect(result.refreshedCart?.items[0].variant?.sku).toBe("RED");
  expect(result.error).toContain("Your cart has changed");
  expect(fetch).toHaveBeenCalledTimes(7);
});
