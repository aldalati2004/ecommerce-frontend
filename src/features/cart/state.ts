import { latinDigits } from "@/shared/i18n/locale";
import type { Cart, CartItem } from "./api";

export function quantityValue(text: string, max: number) {
  const normalized = latinDigits(text.trim());
  if (!/^\d+$/.test(normalized)) return "invalid";
  const value = Number(normalized);
  if (!Number.isSafeInteger(value) || value < 1) return "invalid";
  return value > max ? "excess" : value;
}

export function availability(item: CartItem) {
  if (!item.product || !item.variant || item.max_quantity === null ||
    item.issues.some(issue => issue.code === "unavailable")) return "unavailable";
  if (!item.variant.stock.in_stock || item.max_quantity <= 0 ||
    item.issues.some(issue => issue.code === "out_of_stock")) return "soldOut";
  if (item.issues.some(issue => issue.code === "quantity_exceeds_stock")) return "short";
  if (item.issues.length) return "review";
  return item.variant.stock.low_stock ? "low" : "ready";
}

export function canProceed(cart: Cart) {
  return cart.items.length > 0 && cart.items.every(item => {
    const status = availability(item);
    return status === "ready" || status === "low";
  });
}

// Compare the server's decimal strings, never a client-side recomputation.
export function cartSnapshot(cart: Cart) {
  return JSON.stringify([cart.currency, cart.summary.total.amount, cart.items.map(item =>
    [item.id, item.variant?.id, item.quantity, item.unit_price.amount]).sort(([a], [b]) => Number(a) - Number(b))]);
}
