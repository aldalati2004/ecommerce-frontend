import { describe, expect, it } from "vitest";
import type { Cart, CartItem } from "@/features/cart/api";
import { cartRequest } from "@/features/cart/mutations";
import { availability, canProceed, cartSnapshot, quantityValue } from "@/features/cart/state";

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
