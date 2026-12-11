import "server-only";
import { cache } from "react";
import { laravel } from "@/shared/api/laravel";
import type { CustomerOrder, Invoice } from "@/features/checkout/order-types";

export type CustomerProfile = { f_name: string; l_name: string; email: string; phone: string | null; phone_verified_at?: string | null; roles?: { name: string }[] };
export type OrderSummary = Pick<CustomerOrder, "id" | "status" | "total" | "total_local" | "currency_code"> & { created_at: string | null };
export type AccountInvoice = Omit<Invoice, "issued_at"> & { issued_at: string | null; sale_order_id: number };

export const customerProfile = cache((token: string, store: string, branch: string, currency: string) =>
  laravel<CustomerProfile>("userme", { token, scope: { store, branch, currency } }));
