import type { CartItem } from "@/features/cart/api";

export type CurrencyCode = "USD" | "SYP";
export type Address = { id: number; address_line: string; city: string; country: string; postal_code: string };
export type ShippingMethod = { id: number; name: string; estimated_days: number | null };
export type PaymentMethod = { id: number; name: string; code: string | null };
export type CurrencyOption = { code: CurrencyCode; label: string };
export type Quote = {
  total: string; shipping: string; currency_code: CurrencyCode;
  reviewed_address: Address; address_token: string; cart_token?: string;
};

export function matchesReviewedAddress(quote: Quote, displayed: Address | undefined, id: number) {
  const address = quote?.reviewed_address;
  return !!displayed && displayed.id === id && address?.id === id
    && address.address_line === displayed.address_line && address.city === displayed.city
    && address.country === displayed.country && address.postal_code === displayed.postal_code
    && typeof quote.address_token === "string" && /^[a-f0-9]{64}$/.test(quote.address_token);
}

export type CheckoutState = {
  error?: string;
  refreshedAddresses?: Address[];
  refreshedCart?: { items: CartItem[]; quantity: number };
  retryAt?: number;
  outcomeUnknown?: boolean;
  reviewed?: { quote: Quote; items: CartItem[]; quantity: number; subtotal: string; snapshot: string; addressId: number; shippingId: number; paymentId: number; currency: CurrencyCode };
};

export type CheckoutSelection = { addressId: number; shippingId: number; paymentId: number; currency: CurrencyCode };

export function checkoutPaymentCode(method: PaymentMethod) {
  if (method.code === "sham_cash") return "sham_cash";
  if (method.code === "cash" || (method.code === null && method.name.toLowerCase() === "cash")) return "cash";
  return null;
}
