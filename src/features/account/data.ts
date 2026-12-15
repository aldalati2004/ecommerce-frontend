import "server-only";
import { cache } from "react";
import { laravel, type ShopScope } from "@/shared/api/laravel";
import type { CustomerOrder, Invoice } from "@/features/checkout/order-types";

export type CustomerProfile = { f_name: string; l_name: string; email: string; phone: string | null; phone_verified_at?: string | null; roles?: { name: string }[] };
export type OrderSummary = Pick<CustomerOrder, "id" | "status" | "total" | "total_local" | "currency_code" | "shipment" | "shipment_status"> & { created_at: string | null };
export type AccountInvoice = Omit<Invoice, "issued_at"> & { issued_at: string | null; sale_order_id: number };

export const customerProfile = cache((token: string, store: string, branch: string, currency: string) =>
  laravel<CustomerProfile>("userme", { token, scope: { store, branch, currency } }));

// React cache is per render. The overview and Buy Again share each detail request.
export const purchaseDetail = cache((scope: ShopScope, token: string, id: number) =>
  laravel<CustomerOrder>("my-orders/" + id, { scope, token }).catch(() => null));

export async function unreadNotifications(scope: ShopScope, token: string) {
  const page = await laravel<{ unread_count: number }>("notifications?page=1", { scope, token }).catch(() => null);
  return page && Number.isSafeInteger(page.unread_count) && page.unread_count >= 0 ? page.unread_count : null;
}
