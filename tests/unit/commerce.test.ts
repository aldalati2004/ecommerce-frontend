import { describe, expect, it } from "vitest";
import { maskEmail } from "@/features/auth/presentation";
import { authPath, shopReturn } from "@/features/store-context/navigation";
import { retryAfter } from "@/shared/api/http-error";
import { cartRequest } from "@/features/cart/mutations";
import { isCheckoutAmount, lineSubtotal } from "@/features/checkout/decimal";
import { returnableItems } from "@/features/checkout/order-eligibility";
import { fieldsFor, manualPaymentKind } from "@/features/panel/operation-detail";
import { sessionCookieOptions } from "@/features/auth/session";

describe("session policy and return destinations", () => {
  it.each([
    ["shop_customer", "/", 86400], ["store_manager_session", "/panel", 43200],
    ["store_owner_session", "/panel/owner", 43200], ["store_branch_session", "/panel/staff", 43200],
  ] as const)("expires %s on its issuing path", (name, path, maxAge) => {
    expect(sessionCookieOptions(name)).toMatchObject({ path, maxAge, httpOnly: true, sameSite: "lax" });
    expect(sessionCookieOptions(name, true)).toMatchObject({ path, maxAge: 0 });
  });
  it.each(["//host/shop/default/cart", "https://example.test/shop/default/cart", "/panel/owner", "/shop/default/../../login", "/shop/default/orders/1/qr"])(
    "rejects %s", (input) => expect(shopReturn(input)).toBeUndefined(),
  );
  it("retains a scoped customer destination", () => {
    expect(shopReturn("/shop/default/orders/4?branch=west&currency=SYP&continue=//host")).toBe("/shop/default/orders/4?currency=SYP&branch=west");
  });
  it("parses retry hints and leaves missing hints unset", () => {
    const now = Date.UTC(2026, 4, 5);
    expect(retryAfter("37", now)).toBe(now + 37000);
    expect(retryAfter(new Date(now + 5000).toUTCString(), now)).toBe(now + 5000);
    expect(retryAfter(null, now)).toBeUndefined();
    expect(retryAfter("invalid", now)).toBeUndefined();
  });
});

describe("cart and order contracts", () => {
  it("distinguishes an item id, variant id and collection endpoint", () => {
    expect(cartRequest("update", 4, 9, "3")).toEqual({ path: "Cartuser/4", method: "PUT", body: { quantity: 3 } });
    expect(cartRequest("remove", 4, 9, null)).toEqual({ path: "Cartuser/9", method: "DELETE" });
    expect(cartRequest("remove", 4, null, null)).toEqual({ path: "Cartuser/4", method: "PUT", body: { quantity: 0 } });
    expect(cartRequest("clear", 0, null, null)).toEqual({ path: "Cartuser", method: "DELETE" });
  });
  it.each(["-1", "1.5", "1e3", "", "9007199254740993"])("rejects bad cart quantity %s", (quantity) =>
    expect(cartRequest("update", 4, 9, quantity)).toBeNull());
  it("accepts exact decimal strings without coercing a number", () => {
    expect(isCheckoutAmount("123456789012.0123")).toBe(true);
    expect(isCheckoutAmount("0.00001")).toBe(false);
    expect(isCheckoutAmount(100)).toBe(false);
  });
  it("multiplies saved unit prices by quantity without losing decimal precision", () => {
    expect(lineSubtotal("12.5000", 2)).toBe("25.0000");
    expect(lineSubtotal("0.1001", 3)).toBe("0.3003");
    expect(lineSubtotal("123456789012.0123", 3)).toBe("370370367036.0369");
    expect(lineSubtotal("12.50", 0)).toBeNull();
  });
  it("counts every return except rejected and only against its own item", () => {
    const item = { id: 4, product_name: null, sku: "fixture", quantity: 4, unit_price: "3", unit_price_local: "3" };
    const entry = { id: 1, sale_order_item_id: 4, quantity: 2, reason: "fixture", status: "received",
      refund_amount: null, currency_code: "USD", refund_reference: null, review_note: null };
    expect(returnableItems([item], [entry, { ...entry, status: "rejected" }, { ...entry, sale_order_item_id: 9 }])[0].remaining).toBe(2);
  });
  it("enforces backend cancellation capabilities in admin details", () => {
    expect(fieldsFor("orders", { can_cancel: false }, []).action("cancel", { method: "PATCH", path: "saleOrder/:id/cancel", label: "Cancel" })).toBeNull();
  });
});

describe("manual collection eligibility", () => {
  const row = { status: "pending", sale_order: { status: "pending" }, payment_method: { code: null, name: "Manual collection" } };
  it("allows an eligible legacy order for owner and manager, but not staff", () => {
    expect(manualPaymentKind({ ...row, sale_order: { status: "shipped" } }, "owner")).toBe("legacy");
    expect(manualPaymentKind(row, "manager")).toBe("legacy");
    expect(manualPaymentKind(row, "staff")).toBeNull();
  });
  it("accepts exact cash and submitted Sham Cash, excludes online and completed records", () => {
    expect(manualPaymentKind({ ...row, payment_method: { code: "cash" } }, "staff")).toBe("cash");
    expect(manualPaymentKind({ ...row, payment_method: { code: "sham_cash" }, merchant_reference: "fixture" }, "staff")).toBeNull();
    expect(manualPaymentKind({ ...row, payment_method: { code: "sham_cash" }, merchant_reference: "fixture", transfer_reference: "ref" }, "staff")).toBe("sham_cash");
    expect(manualPaymentKind({ ...row, payment_method: { code: "visa_test" } }, "owner")).toBeNull();
    expect(manualPaymentKind({ ...row, status: "paid" }, "owner")).toBeNull();
  });
});

describe("guest authentication navigation", () => {
  it("carries only scoped product selections through auth", () => {
    const origin = "/shop/default/products/8?variant=13&branch=west&currency=SYP&role=owner";
    const safe = "/shop/default/products/8?currency=SYP&variant=13&branch=west";
    expect(shopReturn(origin)).toBe(safe);
    expect(authPath("/login", origin, false)).toBe("/login?continue=" + encodeURIComponent(safe));
    expect(authPath("/login", origin, true, { verified: "1" })).toBe("/login?verified=1&add=1");
    for (const url of ["/panel", "//outside.test", "/shop/login", "/shop/register", "/shop/default/products/1/../2"]) {
      expect(authPath("/login", url, false)).toBe("/login");
    }
  });

  it("masks both parts of the delivery address and normalizes numerals", () => {
    expect(maskEmail("٤test@example.test")).toBe("4•••@e•••.test");
    expect(maskEmail(undefined)).toBe("•••");
  });
});
