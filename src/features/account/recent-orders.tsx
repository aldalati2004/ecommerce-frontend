import { Suspense } from "react";
import Link from "next/link";
import { currentVariant, photos } from "./purchase-catalog";
import { ProductThumbnail } from "./product-thumbnail";
import { listedPayment } from "@/features/checkout/payment-data";
import { OrderBadges } from "./order-progress";
import { checkoutCopy, moneyLabel } from "@/features/checkout/copy";
import type { CustomerOrder, OrderItem } from "@/features/checkout/order-types";
import type { ShopScope } from "@/shared/api/laravel";
import { displayDate, displayQuantity, latinDigits, type ShopLocale } from "@/shared/i18n/locale";
import { accountCopy } from "./copy";
import { purchaseDetail, type OrderSummary } from "./data";
import { customerShopHref } from "./navigation";
import { AccountRetry } from "./retry";

async function OrderPhoto({ scope, item }: { scope: ShopScope; item: OrderItem }) {
  const variant = await currentVariant(scope, item);
  return <ProductThumbnail sources={photos(variant)} />;
}

type PreviewProps = { order: OrderSummary; title: string; scope: ShopScope; locale: ShopLocale };

function OrderInfo({ order, title, scope, locale, detail, payment }: PreviewProps & { detail?: CustomerOrder | null; payment?: string }) {
  const items = detail?.sale_order_items ?? [];
  const first = items[0];
  return <>
    <div className="account-order-info">
      {first ? <Suspense fallback={<ProductThumbnail />}><OrderPhoto item={first} scope={scope} /></Suspense> : <ProductThumbnail />}
      <div className="account-order-key">
        <strong>{title}</strong>
        {first && <span className="order-product">
          <bdi title={first.product_name ?? first.sku}>{latinDigits(first.product_name ?? first.sku)}</bdi>
          {items.length > 1 && <span className="extra-products">
            <bdi dir="ltr">+{displayQuantity(items.length - 1, locale)}</bdi>
            <span className="visually-hidden">{locale === "ar" ? " منتجات إضافية" : " more products"}</span>
          </span>}
        </span>}
        {order.created_at && <time className="muted" dateTime={order.created_at}>{displayDate(order.created_at, locale)}</time>}
      </div>
    </div>
    <OrderBadges order={detail ?? order} payment={payment} locale={locale} />
  </>;
}

async function OrderPreview({ token, ...props }: PreviewProps & { token: string }) {
  const detail = await purchaseDetail(props.scope, token, props.order.id);
  const payment = detail && await listedPayment(props.scope, token, detail.id, detail.status, detail.payment);
  return <OrderInfo {...props} detail={detail} payment={payment?.state} />;
}

export function RecentOrders({ orders, scope, token, locale }: { orders: OrderSummary[] | null; scope: ShopScope; token: string; locale: ShopLocale }) {
  const copy = accountCopy(locale);
  const labels = checkoutCopy(locale);
  return <section className="customer-account-card account-recent" aria-labelledby="account-recent-title">
    <header className="account-section-header">
      <h2 id="account-recent-title">{copy.recentOrders}</h2>
      <Link className="text-link" href={customerShopHref(scope, "/orders")}>{copy.allOrders}<span className="account-link-arrow" aria-hidden="true" /></Link>
    </header>
    {orders === null ? <div className="account-order-empty">
      <p role="alert">{copy.orderError}</p><AccountRetry locale={locale} />
    </div> : orders.length ? <ul className="account-order-list">
      {orders.slice(0, 3).map((order) => {
        const title = labels.orderTitle(displayQuantity(order.id, locale));
        return <li key={order.id}>
          <Suspense fallback={<OrderInfo order={order} title={title} locale={locale} scope={scope} />}>
            <OrderPreview order={order} title={title} locale={locale} scope={scope} token={token} />
          </Suspense>
          <bdi className="account-order-value" dir="ltr">{latinDigits(moneyLabel(order.total_local ?? order.total, order.total_local == null ? "USD" : order.currency_code))}</bdi>
          <Link className="button secondary account-order-link" href={customerShopHref(scope, "/orders/" + order.id, { from: "account" })}
            aria-label={copy.orderDetails + " · " + title}>{copy.orderDetails}</Link>
        </li>;
      })}
    </ul> : <div className="account-order-empty">
      <ProductThumbnail /><strong>{copy.noOrders}</strong>
      <Link className="button primary" href={customerShopHref(scope)}>{copy.browse}</Link>
    </div>}
  </section>;
}
