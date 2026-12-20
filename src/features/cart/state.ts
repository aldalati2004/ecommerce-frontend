import { latinDigits } from "@/shared/i18n/locale";
import type { Cart, CartItem } from "./api";

export function quantityValue(text: string, max: number) {
  const normalized = latinDigits(text.trim());
  if (!/^\d+$/.test(normalized)) return "invalid";
  const value = Number(normalized);
  if (!Number.isSafeInteger(value) || value < 1) return "invalid";
  return value > max ? "excess" : value;
}

// An overstock draft stays local until the customer reduces it to a valid quantity.
export function stepQuantity(current: number, delta: number, stock: number) {
  if (delta > 0) return current >= stock ? current : current + 1;
  return Math.max(1, current - 1);
}

export function availability(item: CartItem) {
  if (!item.product || !item.variant || item.max_quantity === null ||
    item.issues.some(issue => issue.code === "unavailable")) return "unavailable";
  if (!item.variant.stock.in_stock || item.max_quantity <= 0 ||
    item.issues.some(issue => issue.code === "out_of_stock")) return "soldOut";
  if (item.quantity > item.max_quantity || item.issues.some(issue => issue.code === "quantity_exceeds_stock")) return "short";
  if (item.issues.length) return "review";
  return item.variant.stock.low_stock ? "low" : "ready";
}

export function canProceed(cart: Cart) {
  return cart.items.length > 0 && cart.items.every(item => {
    const status = availability(item);
    return status === "ready" || status === "low";
  });
}

// Keep duplicate choices but ignore API ordering. Never recompute money in the browser.
export function lineSnapshot(items: CartItem[], includePrices = true) {
  return JSON.stringify(items.toSorted((a, b) => a.id - b.id).map(item => [
    item.id, item.product?.id, item.product?.name, item.variant?.id, item.variant?.sku,
    item.variant?.options.map(option => JSON.stringify([option.name, option.value])).sort(),
    item.quantity, includePrices ? [item.unit_price.currency, item.unit_price.amount] : null,
  ]));
}

export function cartSnapshot(cart: Cart) {
  return JSON.stringify([cart.cart_token, cart.currency, cart.summary.total.amount, lineSnapshot(cart.items)]);
}

export function matchesCartToken(cart: Cart, token: unknown) {
  return typeof token === "string" && /^[a-f0-9]{64}$/.test(token) && token === cart.cart_token;
}
