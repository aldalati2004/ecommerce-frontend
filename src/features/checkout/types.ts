import type { CartItem } from "@/features/cart/api";

export type CurrencyCode = "USD" | "SYP";
export type Address = { id: number; address_line: string; city: string; country: string; postal_code: string };
export type ShippingMethod = { id: number; name: string; estimated_days: number | null };
export type PaymentMethod = { id: number; name: string; code: string | null };
export type CurrencyOption = { code: CurrencyCode; label: string };
export type Quote = { total: string; shipping: string; currency_code: CurrencyCode };
export type CheckoutState = {
  error?: string;
  retryAt?: number;
  outcomeUnknown?: boolean;
  reviewed?: { quote: Quote; items: CartItem[]; quantity: number; snapshot: string; addressId: number; shippingId: number; paymentId: number; currency: CurrencyCode };
};

export type CheckoutSelection = { addressId: number; shippingId: number; paymentId: number; currency: CurrencyCode };

export function checkoutPaymentCode(method: PaymentMethod) {
  if (method.code === "sham_cash") return "sham_cash";
  if (method.code === "cash" || (method.code === null && method.name.toLowerCase() === "cash")) return "cash";
  return null;
}
