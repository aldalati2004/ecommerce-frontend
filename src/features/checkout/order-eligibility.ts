import { isCheckoutAmount } from "./decimal";
import type { CustomerOrder, OrderItem, OrderReturn } from "./order-types";

export function returnableItems(items: OrderItem[], returns: OrderReturn[]) {
  return items.map((item) => ({
    ...item,
    remaining: item.quantity - returns.reduce((total, entry) => total + (
      entry.sale_order_item_id === item.id && entry.status !== "rejected" ? entry.quantity : 0
    ), 0),
  })).filter(({ remaining }) => remaining > 0);
}

// Ordinary checkout always has a payment. Only an explicitly empty relation is eligible.
export function missingCashAmount(order: Pick<CustomerOrder, "status" | "payment" | "invoice" | "currency_code" | "total" | "total_local">) {
  if (order.status !== "pending" || order.payment !== null || order.invoice !== null) return null;
  const amount = String(order.total_local ?? order.total);
  return (order.currency_code ?? "USD") === "USD" && isCheckoutAmount(amount) && /[1-9]/.test(amount) ? amount : null;
}
