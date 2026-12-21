import { describe, expect, it } from "vitest";
import type { ShamCashState } from "@/features/checkout/order-types";
import { confirmedAmount, observeOriginal, paymentRevision, paymentView, referenceAllowed, referenceOutcome } from "@/features/checkout/payment-state";
import { checkoutCopy } from "@/features/checkout/copy";

const payment = {
  payment_method_code: "sham_cash", payment_method_name: "Sham Cash", payment_method: null,
  status: "pending", currency_code: "SYP", amount: "150000",
};
const transfer: ShamCashState = {
  order_id: 1, merchant_reference: "test", transfer_reference: null, amount: "150000", currency_code: "SYP",
  qr_image_url: null, verification_status: "awaiting_payment", order_status: "awaiting_payment", invoice: null, review: null,
};

describe("unconfirmed reference submissions", () => {
  const attempt = { original: "OLD", attempted: "NEW", firstSeen: null, retryReady: false };

  it("prioritizes closure over a matching number and distinguishes conflicts from an early read", () => {
    expect(referenceOutcome(attempt, "NEW", false)).toBe("closed");
    expect(referenceOutcome(attempt, "NEW", true)).toBe("matched");
    expect(referenceOutcome(attempt, "OTHER", true)).toBe("conflict");
    expect(referenceOutcome(attempt, "OLD", true)).toBe("unresolved");
    expect(referenceOutcome({ ...attempt, original: null }, null, true)).toBe("unresolved");
  });

  it("requires separate, spaced observations without replacing the original or the attempted value", () => {
    const first = observeOriginal(attempt, 20000);
    expect(first.retryReady).toBe(false);
    expect(observeOriginal(first, 27999).retryReady).toBe(false);
    expect(observeOriginal(first, 28000)).toEqual({ ...first, retryReady: true });
  });

  it("distinguishes checking the saved reference from retrying a save in both languages", () => {
    expect(checkoutCopy("ar").referenceUncertain).toContain("دون إعادة الإرسال");
    expect(checkoutCopy("en").referenceUncertain).toContain("without resending");
    for (const locale of ["ar", "en"] as const) {
      expect(checkoutCopy(locale).checkReference).not.toBe(checkoutCopy(locale).retryReference);
    }
  });
});

describe("customer payment states", () => {
  it("detects corrections during polling even while verification is still pending", () => {
    const pending = { ...transfer, transfer_reference: "A1", verification_status: "awaiting_verification" };
    const revision = paymentRevision(null, pending);
    expect(paymentRevision(null, { ...pending })).toBe(revision);
    expect(paymentRevision(null, { ...pending, transfer_reference: "A2" })).not.toBe(revision);
    expect(paymentRevision(null, { ...pending, verification_status: "paid" })).not.toBe(revision);
  });
  it("does not count the invoice amount as collected before confirmation", () => {
    expect(confirmedAmount(payment)).toBe("0");
    expect(confirmedAmount({ ...payment, status: "failed" })).toBe("0");
    expect(confirmedAmount({ ...payment, status: "paid" })).toBe("150000");
    expect(confirmedAmount({ ...payment, currency_code: null })).toBeNull();
    expect(confirmedAmount(null)).toBeNull();
    expect(paymentView("pending", payment, null)).toMatchObject({ state: "unavailable", complete: false });
  });
  it("permits a first reference and a correction only before a review", () => {
    expect(paymentView("pending", payment, transfer)).toMatchObject({ complete: true, correct: false });
    const verifying = { ...transfer, transfer_reference: "A1", verification_status: "awaiting_verification", order_status: "awaiting_verification" };
    expect(paymentView("pending", payment, verifying)).toMatchObject({ complete: false, correct: true, poll: true });
    expect(referenceAllowed({ ...transfer, merchant_reference: null })).toBe(false);
    expect(referenceAllowed({ ...transfer, currency_code: "EUR" })).toBe(false);
    expect(referenceAllowed({ ...transfer, order_status: "cancelled" })).toBe(false);
    const review = { reason: "underpaid", required_amount: "150000", received_amount: "140000", shortfall: "10000",
      required_currency: "SYP", received_currency: "SYP", message: "Underpaid" };
    expect(paymentView("pending", payment, { ...verifying, verification_status: "underpaid", order_status: "underpaid", review }))
      .toMatchObject({ state: "underpaid", poll: true, correct: false, complete: false });
    expect(referenceAllowed({ ...verifying, review })).toBe(false);
  });
  it("stops updates at terminal states and keeps cash distinct", () => {
    expect(paymentView("cancelled", payment, transfer)).toMatchObject({ state: "unpaid_cancelled", poll: false, complete: false });
    expect(paymentView("paid", { ...payment, status: "paid" })).toMatchObject({ state: "paid", poll: false });
    const cash = { ...payment, payment_method_code: "cash" };
    expect(paymentView("pending", cash)).toMatchObject({ poll: true, complete: false, method: "cash" });
    expect(paymentView("pending", { ...cash, status: "paid" }).poll).toBe(false);
  });
});
