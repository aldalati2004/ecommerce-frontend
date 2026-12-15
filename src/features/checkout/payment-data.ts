import "server-only";
import { laravel, type ShopScope } from "@/shared/api/laravel";
import { methodCode, paymentView } from "./payment-state";
import type { CustomerOrder, ShamCashState } from "./order-types";

// paymentuser and my-orders expose the raw pending status even after review.
export async function listedPayment(scope: ShopScope, token: string, orderId: number, status: string, payment: CustomerOrder["payment"]) {
  const transfer = status === "pending" && methodCode(payment) === "sham_cash"
    && ["pending", "failed"].includes(payment?.status ?? "")
    ? await laravel<ShamCashState>("my-orders/" + orderId + "/sham-cash", { scope, token }).catch(() => null)
    : null;
  return { ...paymentView(status, payment, transfer), transfer };
}
