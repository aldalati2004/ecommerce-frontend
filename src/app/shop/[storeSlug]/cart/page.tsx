import { expireSession } from "@/features/auth/session-expired";
import { Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { SearchParams } from "@/features/catalog/catalog";
import { customerCookie } from "@/features/auth/session";
import { getCart } from "@/features/cart/api";
import { CartControls, ClearCart } from "@/features/cart/cart-controls";
import { checkoutCopy } from "@/features/checkout/copy";
import { displayCurrencyCode, isSlug, shopHref } from "@/features/store-context/navigation";
import { displayQuantity, latinDigits } from "@/shared/i18n/locale";
import { getShopLocale } from "@/shared/i18n/current-locale";
import { shopMessages } from "@/shared/i18n/messages";
import { LaravelError, productImageUrl } from "@/shared/api/laravel";
import { ShopHeader } from "@/shared/layout/shop-header";
import { ShopLoading } from "@/shared/layout/shop-loading";

type Props = { params: Promise<{ storeSlug: string }>; searchParams: Promise<SearchParams> };

async function CartContent({ params, searchParams }: Props) {
  const [{ storeSlug }, query, jar, locale] = await Promise.all([params, searchParams, cookies(), getShopLocale()]);
  const { cart: copy, common } = shopMessages(locale);
  const purchase = checkoutCopy(locale);
  const token = jar.get(customerCookie)?.value;
  const branch = query.branch ?? "main";
  if (!isSlug(storeSlug) || !isSlug(branch)) notFound();
  const scope = { store: storeSlug, branch, currency: displayCurrencyCode(query.currency) };
  const displayCurrency = new URLSearchParams({ currency: scope.currency });
  if (!token) redirect("/login?" + new URLSearchParams({ continue: shopHref(storeSlug, branch, "/cart", displayCurrency) }));
  let cart: Awaited<ReturnType<typeof getCart>> | null = null;
  try {
    cart = await getCart(scope, token);
  } catch (error) {
    if (error instanceof LaravelError && error.status === 401) await expireSession(customerCookie, shopHref(storeSlug, branch, "/cart", displayCurrency));
    if (error instanceof LaravelError && error.status === 404) notFound();
  }

  return (
    <>
      <ShopHeader scope={scope} signedIn locale={locale} cartQuantity={cart?.total_quantity} />
      <main className="shell cart-page">
        <div className="checkout-links">
          <Link className="text-link" href={shopHref(storeSlug, branch, "", displayCurrency)}>{copy.continue}</Link>
          <Link className="text-link" href={shopHref(storeSlug, branch, "/orders")}>{purchase.orders}</Link>
        </div>
        <h1>{copy.title}</h1>
        {query.status === "added" && <p className="notice success" role="status">{copy.added}</p>}
        {query.status === "stock" && <p className="notice error" role="alert">{copy.stockChanged}</p>}
        {query.status === "check" && <p className="notice error" role="alert">{copy.checkAddition}</p>}
        {cart ? cart.items.length ? (
          <div className="cart-list">
            {cart.items.map((item) => {
              const src = productImageUrl(item.product?.image_url ?? null);
              return (
              <article className="cart-line" key={item.id}>
                <div className="shop-cart-item">
                  <div className="shop-cart-photo">{src ? <Image src={src} alt="" width={70} height={70} unoptimized /> : <span className="image-placeholder" />}</div>
                  <div><h2><bdi>{item.product?.name ?? copy.unavailableItem}</bdi></h2><p className="sku"><bdi>{item.variant?.sku}</bdi></p>
                    {item.variant?.options?.map(({ name, value }, index) => <p className="muted" key={index}><bdi>{name}</bdi> · <bdi>{value}</bdi></p>)}
                    <p className="muted">{locale === "ar" ? "سعر القطعة" : "Unit price"} <bdi dir="ltr">{latinDigits(item.unit_price.formatted)}</bdi></p>
                  </div>
                </div>
                <p>{common.quantity} <span>{displayQuantity(item.quantity, locale)}</span></p>
                <strong><bdi dir="ltr">{latinDigits(item.line_total.formatted)}</bdi></strong>
                <CartControls key={item.quantity + ":" + item.max_quantity} scope={scope} id={item.id} variantId={item.variant?.id ?? null}
                  quantity={item.quantity} max={item.max_quantity} locale={locale} />
                {item.issues?.map((issue) => <p key={issue.code} className="notice error">{issue.message}</p>)}
              </article>
            );})}
            <div className="cart-total"><span>{copy.total}</span><strong><bdi dir="ltr">{latinDigits(cart.summary.total.formatted)}</bdi></strong></div>
            <div className="cart-checkout">
              <ClearCart scope={scope} locale={locale} />
              <Link className="button primary" href={shopHref(storeSlug, branch, "/checkout", displayCurrency)}>{purchase.title}</Link>
            </div>
          </div>
        ) : <p className="empty">{copy.empty}</p> : <p className="empty" role="alert">{copy.loadFailed}</p>}
      </main>
    </>
  );
}

export default function CartPage(props: Props) {
  return <Suspense fallback={<ShopLoading />}><CartContent {...props} /></Suspense>;
}
