import { paymentState } from "@/features/account/order-state";
import { latinDigits, type ShopLocale } from "@/shared/i18n/locale";
import { checkoutCopy } from "./copy";
import { isCheckoutAmount } from "./decimal";
import type { CustomerOrder, ShamCashState } from "./order-types";

type RecordPayment = NonNullable<CustomerOrder["payment"]>;

export type UncertainReference = {
  original: string | null; attempted: string; firstSeen: number | null; retryReady: boolean;
};

// Two spaced reads only permit a deliberate retry of the SAME value. The actual
// write is still conditional on Laravel checking the original under its locks.
export const referenceReadInterval = 8000;

export function observeOriginal(attempt: UncertainReference, now: number): UncertainReference {
  const firstSeen = attempt.firstSeen ?? now;
  return { ...attempt, firstSeen, retryReady: now - firstSeen >= referenceReadInterval };
}

export function referenceOutcome(attempt: UncertainReference, current: string | null, editable: boolean) {
  if (!editable) return "closed";
  if (current === attempt.attempted) return "matched";
  return current === attempt.original ? "unresolved" : "conflict";
}

export function methodCode(payment: RecordPayment | null) {
  if (payment?.merchant_reference) return "sham_cash";
  const code = payment?.payment_method_code ?? payment?.payment_method?.code;
  const name = payment?.payment_method_name ?? payment?.payment_method?.name;
  return code ?? (name?.toLowerCase() === "cash" ? "cash" : null);
}

export function paymentName(payment: RecordPayment | null, locale: ShopLocale) {
  const code = methodCode(payment);
  const copy = checkoutCopy(locale);
  if (code === "sham_cash") return copy.sham;
  if (code === "cash") return copy.cash;
  return latinDigits(payment?.payment_method_name ?? payment?.payment_method?.name ??
    (locale === "ar" ? "طريقة دفع غير متاحة" : "Payment method unavailable"));
}

export function referenceAllowed(transfer: ShamCashState) {
  return !!transfer.merchant_reference && !transfer.review && !transfer.invoice
    && ["USD", "SYP"].includes(transfer.currency_code)
    && isCheckoutAmount(String(transfer.amount))
    && ["awaiting_payment", "awaiting_verification"].includes(transfer.verification_status)
    && transfer.order_status === transfer.verification_status;
}

export function paymentView(orderStatus: string, payment: RecordPayment | null, transfer?: ShamCashState | null) {
  const method = methodCode(payment);
  const sham = method === "sham_cash";
  const open = orderStatus === "pending" && !!payment && ["pending", "failed"].includes(payment.status);
  const cancelled = payment?.status === "cancelled" || orderStatus === "cancelled" || transfer?.order_status === "cancelled";
  const state = cancelled ? paymentState({ status: "cancelled" }, payment?.status)
    : sham && open ? transfer?.verification_status ?? "unavailable"
    : method === "cash" && payment?.status === "pending" ? "awaiting_collection"
    : paymentState({ status: orderStatus }, payment?.status);
  const editable = open && sham && !!transfer && referenceAllowed(transfer);
  const complete = editable && state === "awaiting_payment" && !transfer.transfer_reference;
  const correct = editable && state === "awaiting_verification" && !!transfer.transfer_reference;
  const poll = !cancelled && (sham ? open && ["awaiting_verification", "underpaid", "awaiting_review"].includes(state)
    : method === "cash" && ["awaiting_collection", "failed"].includes(state));
  return { method, state, complete, correct, poll, cancelled };
}

// Only detect changes here. Render all amounts and the invoice from a fresh authenticated order.
export function paymentRevision(order: CustomerOrder | null, transfer: ShamCashState | null) {
  return transfer ? JSON.stringify([transfer.order_status, transfer.verification_status, transfer.transfer_reference,
    transfer.invoice?.id, transfer.review?.reason, transfer.review?.received_amount, transfer.review?.received_currency])
    : JSON.stringify([order?.status, order?.payment?.status, order?.invoice?.id]);
}

export function confirmedAmount(payment: RecordPayment | null) {
  if (!payment?.currency_code || !isCheckoutAmount(String(payment.amount))) return null;
  if (payment.status === "paid") return payment.amount;
  if (["pending", "failed"].includes(payment.status)) return "0";
  return null;
}
