import type { ShopLocale } from "@/shared/i18n/locale";
import { displayDate, displayQuantity } from "@/shared/i18n/locale";
import { checkoutCopy, moneyLabel } from "./copy";
import { lineSubtotal } from "./decimal";
import type { CustomerOrder, Invoice } from "./order-types";

export function OrderReceipt({ order, invoice, locale }: { order: CustomerOrder; invoice: Invoice | null; locale: ShopLocale }) {
  const copy = checkoutCopy(locale);
  const ar = locale === "ar";
  const date = invoice?.issued_at?.slice(0, 10);
  const shipment = order.shipment;
  const statuses: Record<string, [string, string]> = {
    unstarted: ["بانتظار التجهيز", "Awaiting preparation"], ready: ["جاهز للشحن", "Ready to ship"],
    shipped: ["تم الشحن", "Shipped"], out_for_delivery: ["خرج للتسليم", "Out for delivery"],
    delivered: ["تم التسليم", "Delivered"], cancelled: ["ملغى", "Cancelled"],
    requested: ["قيد المراجعة", "Requested"], approved: ["مقبول", "Approved"],
    rejected: ["مرفوض", "Rejected"], received: ["تم الاستلام", "Received"],
    refunded: ["تم تسجيل الاسترداد", "Refund recorded"],
  };
  const status = (value: string) => statuses[value]?.[ar ? 0 : 1] ?? value;

  return (
    <section className="checkout-card order-receipt" aria-labelledby="receipt-heading">
      <h2 id="receipt-heading">{invoice ? copy.invoice : copy.summary}</h2>
      <p>{ar ? "تاريخ الطلب" : "Order date"} · <bdi>{displayDate(order.created_at, locale)}</bdi></p>
      {invoice && (
        <dl className="receipt-metadata">
          <div><dt>{copy.invoiceNumber}</dt><dd data-invoice-number><bdi>{invoice.invoice_number}</bdi></dd></div>
          {date && <div><dt>{copy.issued}</dt><dd><bdi><time dateTime={date}>{date}</time></bdi></dd></div>}
        </dl>
      )}
      <ul className="order-items">
        {order.sale_order_items.map((item) => {
          const unitPrice = item.unit_price_local ?? item.unit_price;
          const currency = item.unit_price_local === null ? "USD" : order.currency_code;
          const subtotal = lineSubtotal(unitPrice, item.quantity);
          return <li key={item.id} className="receipt-item">
            <span><bdi>{item.product_name ?? item.sku}</bdi> × <bdi>{displayQuantity(item.quantity, locale)}</bdi></span>
            <dl className="receipt-item-prices">
              <div><dt>{copy.unitPrice}</dt><dd><bdi>{moneyLabel(unitPrice, currency)}</bdi></dd></div>
              {subtotal !== null && <div><dt>{copy.lineSubtotal}</dt><dd><bdi>{moneyLabel(subtotal, currency)}</bdi></dd></div>}
            </dl>
          </li>;
        })}
      </ul>
      {order.currency_code !== "USD" && order.sale_order_items.some((item) => item.unit_price_local !== null) &&
        <small className="muted">{copy.lineRounding}</small>}
      <dl className="checkout-amounts">
        <div><dt>{copy.shippingCost}</dt>
          <dd><bdi>{moneyLabel(order.shipping_cost_local ?? order.shipping_cost, order.shipping_cost_local === null ? "USD" : order.currency_code)}</bdi></dd>
        </div>
        <div><dt>{copy.total}</dt><dd><bdi>{moneyLabel(order.total_local ?? order.total, order.currency_code)}</bdi></dd></div>
      </dl>
      <div className="receipt-delivery">
          <strong>{copy.delivery}</strong>
          {order.address ? <p><bdi>{[order.address.address_line, order.address.city, order.address.country, order.address.postal_code].join(", ")}</bdi></p>
            : <p>{ar ? "عنوان هذا الطلب غير متاح." : "The shipping address for this order is unavailable."}</p>}
          {order.shipping_method && <p><bdi>{order.shipping_method.name}</bdi></p>}
          {order.shipment_status && <p>{status(order.shipment_status)}</p>}
          {shipment?.carrier && <p>{ar ? "شركة الشحن" : "Carrier"} · <bdi>{shipment.carrier}</bdi></p>}
          {shipment?.tracking_number && <p>{ar ? "رقم التتبع" : "Tracking number"} · <bdi>{shipment.tracking_number}</bdi></p>}
          {shipment?.estimated_delivery_date && <p>{ar ? "التسليم المتوقع" : "Estimated delivery"} · <bdi>{shipment.estimated_delivery_date}</bdi></p>}
      </div>
      {!!order.returns?.length && <section>
        <h3>{ar ? "المرتجعات" : "Returns"}</h3>
        <ul className="order-items">{order.returns.map((entry) => <li key={entry.id}>
          <span><bdi>#{entry.id}</bdi> · {status(entry.status)} · <bdi>{entry.quantity}</bdi><br />
            <bdi>{order.sale_order_items.find((item) => item.id === entry.sale_order_item_id)?.product_name ?? entry.reason}</bdi>
            {entry.review_note && <><br /><bdi>{entry.review_note}</bdi></>}</span>
          {entry.status === "refunded" && entry.refund_amount && entry.currency_code && <span>
            <bdi>{moneyLabel(entry.refund_amount, entry.currency_code)}</bdi>
            {entry.refund_reference && <><br /><bdi>{entry.refund_reference}</bdi></>}
          </span>}
        </li>)}</ul>
      </section>}
    </section>
  );
}
