import { describe, expect, it } from "vitest";
import { missingCashAmount } from "@/features/checkout/order-eligibility";
import { refundSummary } from "@/features/account/refund-summary";
import { moneyLabel } from "@/features/checkout/copy";
import { displayDate } from "@/shared/i18n/locale";
import { fulfillmentState, paymentState, returnedItems, shipmentSteps, statusText } from "@/features/account/order-state";

describe("customer order display", () => {
  it("keeps payment and fulfillment independent", () => {
    expect(fulfillmentState({ status: "paid" })).toBe("unstarted");
    expect(paymentState({ status: "paid" }, "paid")).toBe("paid");
    expect(paymentState({ status: "delivered" })).toBe("unavailable");
    expect(paymentState({ status: "pending", shipment_status: "shipped" }, "pending")).toBe("pending");
    expect(fulfillmentState({ status: "pending", shipment_status: "shipped" })).toBe("shipped");
  });

  it("shows the current stage and no unrecorded optional stop", () => {
    expect(shipmentSteps({ status: "paid", shipment_status: "ready" })).toEqual([
      { key: "unstarted", progress: "done" },
      { key: "ready", progress: "current" },
      { key: "shipped", progress: "next" },
      { key: "delivered", progress: "next" },
    ]);
    const delivered = { status: "paid", shipment_status: "delivered" };
    const shipment = { status: "delivered", tracking_number: null, carrier: null, estimated_delivery_date: null };
    expect(shipmentSteps(delivered).at(-1)).toEqual({ key: "delivered", progress: "done" });
    expect(fulfillmentState({ status: "refunded", shipment_status: "delivered" })).toBe("delivered");
    expect(shipmentSteps(delivered).some(step => step.key === "out_for_delivery")).toBe(false);
    expect(shipmentSteps({ ...delivered, shipment: { ...shipment, out_for_delivery_at: "2026-12-11 12:01:10" } }))
      .toContainEqual({ key: "out_for_delivery", progress: "done" });
    expect(shipmentSteps({ status: "paid", shipment_status: "out_for_delivery" }))
      .toContainEqual({ key: "out_for_delivery", progress: "current" });
  });

  it.each(["cancelled", "returned"])("does not present %s as an active shipment", status => {
    expect(shipmentSteps({ status })).toEqual([]);
  });

  it("distinguishes partial returns from a full return and excludes requests", () => {
    const items = [{ id: 1, quantity: 2 }, { id: 2, quantity: 1 }];
    const entry = { sale_order_item_id: 1, status: "requested", quantity: 1 };
    expect(returnedItems(items, [entry, { ...entry, status: "approved" }])).toBeNull();
    const partial = { ...entry, status: "refunded" };
    expect(returnedItems(items, [partial])).toBe("partial_return");
    expect(returnedItems(items, [partial, { ...partial, status: "received" }, { ...partial, sale_order_item_id: 2 }])).toBe("returned");
  });

  it("distinguishes cancelled unpaid orders from completed payments", () => {
    expect(paymentState({ status: "cancelled" }, "pending")).toBe("unpaid_cancelled");
    expect(paymentState({ status: "cancelled" }, "paid")).toBe("paid");
    expect(statusText("confirmed", "ar")).toBe("مؤكد");
    expect(statusText("ready", "en")).toBe("Ready to ship");
  });
});

describe("customer receipts", () => {
  const payment = { status: "paid", amount: 30, currency_code: "USD" };
  const refund = { id: 1, status: "refunded", refund_amount: "12.5000", currency_code: "USD" };

  it("counts only recorded refunds and keeps the original payment intact", () => {
    const open = ["pending", "requested", "approved", "received", "rejected"].map((status, i) => ({ ...refund, id: i + 2, status }));
    expect(refundSummary(open, payment, "USD")).toBeNull();
    const result = refundSummary([refund, ...open, refund], payment, "USD");
    expect(moneyLabel(payment.amount, "USD")).toBe("30.00 USD");
    expect(moneyLabel(result!.refunded, "USD")).toBe("12.50 USD");
    expect(moneyLabel(result!.net!, "USD")).toBe("17.50 USD");
  });

  it("sums four-decimal refunds and displays zero for a full refund", () => {
    const entries = [{ ...refund, refund_amount: "12.5001" }, { ...refund, id: 2, refund_amount: "17.4999" }];
    const result = refundSummary(entries, payment, "USD");
    expect(result).toEqual({ refunded: "30.0000", net: "0.0000" });
    expect(moneyLabel(result!.net!, "USD")).toBe("0.00 USD");
  });

  it("never derives a net payment from incomplete or conflicting data", () => {
    for (const source of [null, { ...payment, amount: null }, { ...payment, amount: "10.00" },
      { ...payment, status: "pending" }, { ...payment, currency_code: "SYP" }]) {
      expect(refundSummary([refund], source, "USD")).toEqual({ refunded: "12.5000", net: null });
    }
    expect(refundSummary([refund, { ...refund, id: 2, refund_amount: null }], payment, "USD")).toBeNull();
    expect(refundSummary([refund], payment, "SYP")).toBeNull();
  });

  it.each(["ar", "en"] as const)("formats all receipt timestamps consistently in %s", locale => {
    const date = displayDate("2026-12-11T18:52:27.000000Z", locale);
    expect(displayDate("2026-12-11 18:52:31", locale)).toBe(date);
    expect(date).toContain("2026");
    expect(date).not.toMatch(/[٠-٩۰-۹]/);
  });
});

it("offers cash only for a pending USD order with explicitly absent payment and invoice", () => {
  const base = { status: "pending", payment: null, invoice: null, currency_code: "USD", total: "30.00", total_local: null };
  expect(missingCashAmount(base)).toBe("30.00");
  for (const status of ["paid", "delivered", "cancelled", "awaiting_payment", "awaiting_verification"]) {
    expect(missingCashAmount({ ...base, status })).toBeNull();
  }
  expect(missingCashAmount({ ...base, total: "0.00" })).toBeNull();
  expect(missingCashAmount({ ...base, currency_code: "SYP" })).toBeNull();
  expect(missingCashAmount({ ...base, invoice: { id: 1, invoice_number: "INV-1", issued_at: "" } })).toBeNull();
  expect(missingCashAmount({ ...base, payment: { status: "pending", payment_method_name: "Cash",
    payment_method_code: "cash", payment_method: null } })).toBeNull();
});
