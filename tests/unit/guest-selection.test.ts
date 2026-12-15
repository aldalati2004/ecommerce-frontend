import { describe, expect, it } from "vitest";
import { checkSelection, pastedCode } from "@/features/auth/selection";
import { authPath, formSelection, shopReturn } from "@/features/store-context/navigation";

const choice = {
  store: "default", branch: "main", productId: 8, variantId: 13, quantity: 2, currency: "USD",
  unitPrice: "42.90 USD", selection: "12345678-1234-1234-1234-123456789abc", expiresAt: 1, replaced: false,
};
const row = {
  id: 13, sku: "SKU", available_quantity: 2,
  price_money: { local: { amount: 42.9, currency: "USD", formatted: "$ 42.90 USD" } },
  product: { id: 8, is_active: true, name: "Product", image_url: null, description: null },
};

describe("guest selection", () => {
  it("requires an exact available item with the same displayed unit price and currency", () => {
    expect(checkSelection(choice, row)).toBeUndefined();
    expect(checkSelection(choice, { ...row, available_quantity: 1 })).toBe("stock");
    expect(checkSelection(choice, { ...row, available_quantity: 0 })).toBe("stock");
    expect(checkSelection({ ...choice, currency: "SYP" }, row)).toBe("changed");
    expect(checkSelection({ ...choice, unitPrice: "42.89 USD" }, row)).toBe("changed");
    expect(checkSelection(choice, null)).toBe("unavailable");
    expect(checkSelection(choice, { ...row, id: 14 })).toBe("unavailable");
    expect(checkSelection(choice, { ...row, product: { ...row.product, is_active: false } })).toBe("unavailable");
    expect(checkSelection({ ...choice, productId: 99 }, row)).toBe("unavailable");
  });
  it("keeps an explicit choice across auth and never takes its identity from a stale URL alone", () => {
    const form = new FormData();
    form.set("selection", choice.selection);
    expect(formSelection(form)).toBe(false);
    form.set("add", "1");
    expect(authPath("/login", "/panel", formSelection(form))).toBe("/login?add=1&selection=" + choice.selection);
    form.set("selection", "bad");
    expect(formSelection(form)).not.toEqual(choice.selection);
  });
  it("preserves catalog search and drops untrusted destinations", () => {
    expect(shopReturn("/shop/default?q=bag&sort=price&brand=1,3&branch=west&role=owner&continue=//host"))
      .toBe("/shop/default?currency=USD&q=bag&brand=1%2C3&sort=price&branch=west");
  });
  it("pastes mixed case intact and rejects ambiguous or truncated input", () => {
    expect(pastedCode(" aB_2 cDeF 000Z\n")).toBe("aB_2cDeF000Z");
    for (const value of ["", "ab", "ABCDEFGHIJKL1", "ABCD-1234567", "code: aB_2cDeF000Z"]) {
      expect(pastedCode(value)).toBeNull();
    }
  });
});
