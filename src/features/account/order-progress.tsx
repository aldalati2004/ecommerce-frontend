import type { CustomerOrder } from "@/features/checkout/order-types";
import type { ShopLocale } from "@/shared/i18n/locale";
import type { OrderSummary } from "./data";
import { fulfillmentState, paymentState, shipmentSteps, statusText } from "./order-state";

export function OrderBadges({ order, payment, locale }: {
  order: OrderSummary; payment?: string | null; locale: ShopLocale;
}) {
  const ar = locale === "ar";
  const paid = paymentState(order, payment);
  const shipping = fulfillmentState(order);
  return <span className="customer-status-pair">
    <span className="account-order-status" data-status={paid} data-kind="payment">
      {ar ? "الدفع" : "Payment"} · {statusText(paid, locale)}
    </span>
    <span className="account-order-status" data-status={shipping} data-kind="shipment">
      {ar ? "الشحن" : "Shipping"} · {statusText(shipping, locale)}
    </span>
  </span>;
}

export function OrderProgress({ order, locale }: { order: CustomerOrder; locale: ShopLocale }) {
  const ar = locale === "ar";
  const state = fulfillmentState(order);
  const steps = shipmentSteps(order);
  const upcoming: Record<string, string> = ar
    ? { ready: "التجهيز", shipped: "الشحن", delivered: "التسليم" }
    : { ready: "Preparation", shipped: "Shipping", delivered: "Delivery" };
  return <section className="checkout-card customer-tracking" aria-labelledby="shipment-heading">
    <header>
      <h2 id="shipment-heading">{ar ? "تتبّع الطلب" : "Order tracking"}</h2>
      <span className="account-order-status" data-status={state}>{statusText(state, locale)}</span>
    </header>
    {steps.length > 0 && <ol>
      {steps.map(({ key, progress }) => <li key={key} data-step={key} data-progress={progress}
        aria-current={progress === "current" ? "step" : undefined}>
        <span aria-hidden="true">{progress === "done" && <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
          <path d="m3 8 3 3 7-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>}</span>
        <span className="visually-hidden">{progress === "done" ? (ar ? "مكتمل" : "Completed")
          : progress === "current" ? (ar ? "الحالي" : "Current") : (ar ? "لاحقاً" : "Remaining")} </span>
        {progress === "next" ? upcoming[key] : statusText(key, locale)}
      </li>)}
    </ol>}
  </section>;
}
