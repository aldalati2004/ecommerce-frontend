import { describe, expect, it } from "vitest";
import type { Cart, CartItem } from "@/features/cart/api";
import { cartRequest } from "@/features/cart/mutations";
import { availability, canProceed, cartSnapshot, matchesCartToken, quantityValue, stepQuantity } from "@/features/cart/state";

function money(amount: string) {
  return { amount, currency: "USD", formatted: amount + " USD" };
}

function item(id: number, quantity = 2): CartItem {
  return {
    id, quantity, max_quantity: 4, issues: [],
    unit_price: money("12.50"), line_total: money("25.00"),
    product: { id: 1, name: "Lamp", image_url: null },
    variant: { id: id + 20, sku: "SKU-" + id, options: [], stock: { in_stock: true, low_stock: true } },
  };
}

function cart(...items: CartItem[]): Cart {
  return {
    items, total_quantity: items.reduce((sum, row) => sum + row.quantity, 0), currency: "USD",
    summary: { subtotal: money("50.00"), total: money("50.00"), tax: null, shipping: null },
  };
}

describe("customer cart", () => {
  it("accepts digits in either script and respects the actual limit", () => {
    expect(quantityValue(" ٤ ", 4)).toBe(4);
    expect(quantityValue("۱۲", 30)).toBe(12);
    expect(quantityValue("5", 4)).toBe("excess");
    for (const text of ["0", "-1", "", "1.5", "1e2", "9007199254740993"]) {
      expect(quantityValue(text, 10)).toBe("invalid");
      expect(cartRequest("update", 1, 21, text)).toBeNull();
    }
  });
  it("steps by one even above stock, keeping an excessive draft out of checkout", () => {
    expect(stepQuantity(13, -1, 20)).toBe(12);
    expect(stepQuantity(13, -1, 9)).toBe(12);
    expect(stepQuantity(12, -1, 9)).toBe(11);
    expect(stepQuantity(13, 1, 9)).toBe(13);
    expect(stepQuantity(19, 1, 20)).toBe(20);
    expect(stepQuantity(20, 1, 20)).toBe(20);
    expect(stepQuantity(1, -1, 20)).toBe(1);
    expect(canProceed(cart({ ...item(1, 13), max_quantity: 9 }))).toBe(false);
    for (const value of [9, 10, 11, 13, 19, 20]) expect(quantityValue(String(value), 20)).toBe(value);
    expect(quantityValue("21", 20)).toBe("excess");
  });
  it("keeps stock issues distinct from a display ceiling", () => {
    expect(availability(item(1))).toBe("low");
    expect(canProceed(cart(item(1)))).toBe(true);
    expect(canProceed(cart())).toBe(false);
    expect(availability({ ...item(1), max_quantity: 0 })).toBe("soldOut");
    expect(availability({ ...item(1), variant: null })).toBe("unavailable");
    for (const code of ["quantity_exceeds_stock", "out_of_stock", "unavailable", "unknown"]) {
      expect(canProceed(cart(item(1), { ...item(2), issues: [{ code, message: code }] }))).toBe(false);
    }
  });
  it("binds the product, SKU, option names and values while ignoring option order", () => {
    const row = item(1);
    const options = [{ name: "Color", value: "Blue" }, { name: "Capacity", value: "64GB" }];
    const variant = { ...row.variant!, options };
    const snapshot = cartSnapshot(cart({ ...row, variant }));
    expect(cartSnapshot(cart({ ...row, variant: { ...variant, options: [...options].reverse() } }))).toBe(snapshot);
    for (const change of [
      { product: { ...row.product!, id: 42 } },
      { variant: { ...variant, sku: "OTHER" } },
      { variant: { ...variant, options: [{ name: "Finish", value: "Blue" }, options[1]] } },
      { variant: { ...variant, options: [options[0], { name: "Capacity", value: "128GB" }] } },
      { unit_price: { ...row.unit_price, currency: "SYP" } },
    ]) {
      expect(cartSnapshot(cart({ ...row, variant, ...change }))).not.toBe(snapshot);
    }
  });
  it("requires a valid matching quote token even if the totals match", () => {
    const reviewed = { ...cart(item(1)), cart_token: "a".repeat(64) };
    expect(matchesCartToken(reviewed, reviewed.cart_token)).toBe(true);
    expect(matchesCartToken(reviewed, "b".repeat(64))).toBe(false);
    expect(matchesCartToken(cart(item(1)), undefined)).toBe(false);
    expect(matchesCartToken({ ...reviewed, cart_token: "invalid" }, "invalid")).toBe(false);
  });
  it("detects changed quantities, variants, currency or prices even for the same total", () => {
    const a = item(1), b = item(2);
    const snapshot = cartSnapshot(cart(a, b));
    expect(cartSnapshot(cart(b, a))).toBe(snapshot);
    expect(cartSnapshot(cart({ ...a, quantity: 1 }, b))).not.toBe(snapshot);
    expect(cartSnapshot(cart({ ...a, variant: b.variant }, b))).not.toBe(snapshot);
    expect(cartSnapshot(cart({ ...a, unit_price: money("12.51") }, b))).not.toBe(snapshot);
    expect(cartSnapshot({ ...cart(a, b), currency: "SYP" })).not.toBe(snapshot);
  });
});
