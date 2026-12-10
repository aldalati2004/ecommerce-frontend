import type { ShopLocale } from "@/shared/i18n/locale";
import { displayQuantity } from "@/shared/i18n/locale";
import { checkoutCopy, moneyLabel } from "./copy";
import type { CustomerOrder, Invoice } from "./order-types";

export function OrderReceipt({ order, invoice, locale }: { order: CustomerOrder; invoice: Invoice | null; locale: ShopLocale }) {
  const copy = checkoutCopy(locale);
  const date = invoice?.issued_at?.slice(0, 10);

  return (
    <section className="checkout-card order-receipt" aria-labelledby="receipt-heading">
      <h2 id="receipt-heading">{invoice ? copy.invoice : copy.summary}</h2>
      {invoice && (
        <dl className="receipt-metadata">
          <div><dt>{copy.invoiceNumber}</dt><dd data-invoice-number><bdi>{invoice.invoice_number}</bdi></dd></div>
          {date && <div><dt>{copy.issued}</dt><dd><bdi><time dateTime={date}>{date}</time></bdi></dd></div>}
        </dl>
      )}
      <ul className="order-items">
        {order.sale_order_items.map((item) => (
          <li key={item.id}>
            <span><bdi>{item.product_name ?? item.sku}</bdi> × <bdi>{displayQuantity(item.quantity, locale)}</bdi></span>
            <bdi>{moneyLabel(item.unit_price_local ?? item.unit_price, item.unit_price_local === null ? "USD" : order.currency_code)}</bdi>
          </li>
        ))}
      </ul>
      <dl className="checkout-amounts">
        <div><dt>{copy.shippingCost}</dt>
          <dd><bdi>{moneyLabel(order.shipping_cost_local ?? order.shipping_cost, order.shipping_cost_local === null ? "USD" : order.currency_code)}</bdi></dd>
        </div>
        <div><dt>{copy.total}</dt><dd><bdi>{moneyLabel(order.total_local ?? order.total, order.currency_code)}</bdi></dd></div>
      </dl>
      {(order.address || order.shipping_method) && (
        <div className="receipt-delivery">
          <strong>{copy.delivery}</strong>
          {order.address && <p><bdi>{[order.address.address_line, order.address.city, order.address.country, order.address.postal_code].join(", ")}</bdi></p>}
          {order.shipping_method && <p><bdi>{order.shipping_method.name}</bdi></p>}
        </div>
      )}
    </section>
  );
}
