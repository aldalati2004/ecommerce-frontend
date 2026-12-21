import type { ShopLocale } from "@/shared/i18n/locale";
import { displayDate, displayQuantity, latinDigits } from "@/shared/i18n/locale";
import { refundSummary } from "@/features/account/refund-summary";
import { returnedItems, statusText } from "@/features/account/order-state";
import { checkoutCopy, moneyLabel } from "./copy";
import { lineSubtotal } from "./decimal";
import type { CustomerOrder, Invoice } from "./order-types";

export function OrderReceipt({ order, invoice, locale }: { order: CustomerOrder; invoice: Invoice | null; locale: ShopLocale }) {
  const copy = checkoutCopy(locale);
  const ar = locale === "ar";
  const currency = order.total_local == null ? "USD" : order.currency_code;
  const refund = refundSummary(order.returns ?? [], order.payment, currency);
  const returned = returnedItems(order.sale_order_items, order.returns ?? []);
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
          <div><dt>{copy.invoiceNumber}</dt><dd data-invoice-number><bdi>{latinDigits(invoice.invoice_number)}</bdi></dd></div>
          {invoice.issued_at && <div><dt>{copy.issued}</dt><dd><bdi><time dateTime={invoice.issued_at}>{displayDate(invoice.issued_at, locale)}</time></bdi></dd></div>}
        </dl>
      )}
      <ul className="order-items">
        {order.sale_order_items.map((item) => {
          const unitPrice = item.unit_price_local ?? item.unit_price;
          const currency = item.unit_price_local === null ? "USD" : order.currency_code;
          const subtotal = lineSubtotal(unitPrice, item.quantity);
          return <li key={item.id} className="receipt-item">
            <span><bdi>{latinDigits(item.product_name ?? item.sku)}</bdi> × <bdi>{displayQuantity(item.quantity, locale)}</bdi></span>
            <dl className="receipt-item-prices">
              <div><dt>{copy.unitPrice}</dt><dd><bdi dir="ltr">{moneyLabel(unitPrice, currency)}</bdi></dd></div>
              {subtotal !== null && <div><dt>{copy.lineSubtotal}</dt><dd><bdi dir="ltr">{moneyLabel(subtotal, currency)}</bdi></dd></div>}
            </dl>
          </li>;
        })}
      </ul>
      {order.currency_code !== "USD" && order.sale_order_items.some((item) => item.unit_price_local !== null) &&
        <small className="muted">{copy.lineRounding}</small>}
      <dl className="checkout-amounts">
        <div><dt>{copy.shippingCost}</dt>
          <dd><bdi dir="ltr">{moneyLabel(order.shipping_cost_local ?? order.shipping_cost, order.shipping_cost_local === null ? "USD" : order.currency_code)}</bdi></dd>
        </div>
        <div><dt>{copy.total}</dt><dd><bdi dir="ltr">{moneyLabel(order.total_local ?? order.total, currency)}</bdi></dd></div>
      </dl>
      {refund && <dl className="receipt-metadata" data-refund-summary>
        <div><dt>{ar ? "المبلغ المسترد" : "Refunded"}</dt><dd><bdi dir="ltr">{moneyLabel(refund.refunded, currency)}</bdi></dd></div>
        {refund.net !== null && <div><dt>{ar ? "صافي المدفوع" : "Net paid"}</dt>
          <dd><strong><bdi dir="ltr">{moneyLabel(refund.net, currency)}</bdi></strong></dd></div>}
      </dl>}
      <div className="receipt-delivery">
          <strong>{copy.delivery}</strong>
          {order.address ? <p><bdi>{latinDigits([order.address.address_line, order.address.city, order.address.country, order.address.postal_code].join(", "))}</bdi></p>
            : <p>{ar ? "عنوان هذا الطلب غير متاح." : "The shipping address for this order is unavailable."}</p>}
          {order.shipping_method && <p><bdi>{latinDigits(order.shipping_method.name)}</bdi></p>}
          {order.shipment_status && <p>{status(order.shipment_status)}</p>}
          {shipment?.carrier && <p>{ar ? "شركة الشحن" : "Carrier"} · <bdi>{latinDigits(shipment.carrier)}</bdi></p>}
          {shipment?.tracking_number && <p>{ar ? "رقم التتبع" : "Tracking number"} · <bdi>{latinDigits(shipment.tracking_number)}</bdi></p>}
          {shipment?.estimated_delivery_date && <p>{ar ? "التسليم المتوقع" : "Estimated delivery"} · <bdi>{displayDate(shipment.estimated_delivery_date, locale)}</bdi></p>}
      </div>
      {!!order.returns?.length && <section>
        <h3>{ar ? "المرتجعات" : "Returns"}{returned && <> · {statusText(returned, locale)}</>}</h3>
        <ul className="order-items">{order.returns.map((entry) => <li key={entry.id}>
          <span><bdi>#{entry.id}</bdi> · {status(entry.status)} · <bdi>{entry.quantity}</bdi><br />
            <bdi>{order.sale_order_items.find((item) => item.id === entry.sale_order_item_id)?.product_name ?? entry.reason}</bdi>
            {entry.review_note && <><br /><bdi>{entry.review_note}</bdi></>}</span>
          {entry.status === "refunded" && entry.refund_amount && entry.currency_code && <span>
            <bdi dir="ltr">{moneyLabel(entry.refund_amount, entry.currency_code)}</bdi>
            {entry.refunded_at && <><br /><bdi><time dateTime={entry.refunded_at}>{displayDate(entry.refunded_at, locale)}</time></bdi></>}
            {entry.refund_reference && <><br /><bdi>{latinDigits(entry.refund_reference)}</bdi></>}
          </span>}
        </li>)}</ul>
      </section>}
    </section>
  );
}
