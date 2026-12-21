import type { CustomerOrder, OrderItem, OrderReturn } from "@/features/checkout/order-types";
import { paymentLabel } from "@/features/checkout/copy";
import { latinDigits, type ShopLocale } from "@/shared/i18n/locale";

type OrderState = Pick<CustomerOrder, "status" | "shipment" | "shipment_status">;

const labels: Record<string, [string, string]> = {
  unstarted: ["بانتظار التجهيز", "Awaiting preparation"],
  ready: ["جاهز للشحن", "Ready to ship"],
  out_for_delivery: ["خرج للتسليم", "Out for delivery"],
  awaiting_collection: ["بانتظار التحصيل", "Awaiting collection"],
  pending: ["قيد الانتظار", "Pending"],
  confirmed: ["مؤكد", "Confirmed"],
  partial_return: ["إرجاع جزئي", "Partial return"],
  unavailable: ["غير متاح", "Unavailable"],
  unpaid_cancelled: ["غير مدفوع (ملغى)", "Unpaid (cancelled)"],
};

export function statusText(state: string, locale: ShopLocale) {
  return Object.hasOwn(labels, state) ? labels[state][locale === "ar" ? 0 : 1] : latinDigits(paymentLabel(state, locale));
}

export function paymentState(order: OrderState, payment?: string | null) {
  if (order.status === "cancelled" && payment === "pending") return "unpaid_cancelled";
  if (payment) return payment;
  return ["paid", "refunded", "partially_refunded", "awaiting_payment", "awaiting_verification"].includes(order.status)
    ? order.status : "unavailable";
}

// Only received goods count. A request or approval isn't a physical return.
export function returnedItems(items: Pick<OrderItem, "id" | "quantity">[], returns: Pick<OrderReturn, "sale_order_item_id" | "quantity" | "status">[]) {
  if (!items.length) return null;
  const quantities = new Map<number, number>();
  for (const entry of returns) {
    if (entry.status !== "received" && entry.status !== "refunded") continue;
    const id = entry.sale_order_item_id;
    quantities.set(id, (quantities.get(id) ?? 0) + entry.quantity);
  }
  if (!items.some(item => quantities.has(item.id))) return null;
  return items.every(item => (quantities.get(item.id) ?? 0) >= item.quantity) ? "returned" : "partial_return";
}

export function fulfillmentState(order: OrderState) {
  if (order.status === "cancelled") return order.status;
  // Mirrors SaleOrders::shipmentStatus for list entries without shipment_status.
  return order.shipment_status ?? order.shipment?.status ??
    (["shipped", "delivered", "returned"].includes(order.status) ? order.status : "unstarted");
}

export function shipmentSteps(order: OrderState) {
  const state = fulfillmentState(order);
  const steps = ["unstarted", "ready", "shipped"];
  // Laravel allows shipped -> delivered without an out_for_delivery event.
  if (state === "out_for_delivery" || (state === "delivered" && order.shipment?.out_for_delivery_at)) {
    steps.push("out_for_delivery");
  }
  steps.push("delivered");
  const current = steps.indexOf(state);
  if (current < 0) return [];
  return steps.map((key, index) => ({
    key, progress: state === "delivered" || index < current ? "done" : index === current ? "current" : "next",
  }));
}
