import { isCheckoutAmount } from "@/features/checkout/decimal";
import type { CustomerOrder, OrderReturn } from "@/features/checkout/order-types";

type Payment = Pick<NonNullable<CustomerOrder["payment"]>, "amount" | "currency_code" | "status">;
type Refund = Pick<OrderReturn, "id" | "status" | "refund_amount" | "currency_code">;

// Laravel stores refunds to four decimal places. Keep that precision until display.
function units(value: string | number | null | undefined) {
  const amount = String(value);
  if (!isCheckoutAmount(amount)) return null;
  const [whole, fraction = ""] = amount.split(".");
  return BigInt(whole + fraction.padEnd(4, "0"));
}

function decimal(value: bigint) {
  const digits = value.toString().padStart(5, "0");
  return digits.slice(0, -4) + "." + digits.slice(-4);
}

export function refundSummary(returns: Refund[], payment: Payment | null, currency: string) {
  const seen = new Set<number>();
  let refunded = BigInt(0);
  for (const entry of returns) {
    // Receiving a return can set refund_amount before any refund has been issued.
    if (entry.status !== "refunded" || seen.has(entry.id)) continue;
    const amount = units(entry.refund_amount);
    if (amount === null || entry.currency_code !== currency) return null;
    seen.add(entry.id);
    refunded += amount;
  }
  if (!seen.size) return null;
  const paid = payment?.status === "paid" && payment.currency_code === currency ? units(payment.amount) : null;
  return {
    refunded: decimal(refunded),
    net: paid !== null && paid >= refunded ? decimal(paid - refunded) : null,
  };
}
