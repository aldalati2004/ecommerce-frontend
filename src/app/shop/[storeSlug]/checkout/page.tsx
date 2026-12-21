import { expireSession } from "@/features/auth/session-expired";
import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { customerCookie } from "@/features/auth/session";
import { getCart } from "@/features/cart/api";
import type { SearchParams } from "@/features/catalog/catalog";
import { checkoutCopy } from "@/features/checkout/copy";
import { CheckoutForm } from "@/features/checkout/checkout-form";
import { shippingOptions } from "@/features/checkout/shipping";
import { checkoutPaymentCode, type Address, type CurrencyOption, type PaymentMethod } from "@/features/checkout/types";
import { isSlug, displayCurrencyCode } from "@/features/store-context/navigation";
import { laravel, LaravelError, productImageUrl, type ShopScope } from "@/shared/api/laravel";
import { getShopLocale } from "@/shared/i18n/current-locale";
import { AccountHeader } from "@/features/account/account-header";
import { AccountRetry } from "@/features/account/retry";
import { canProceed } from "@/features/cart/state";
import { customerShopHref } from "@/features/account/navigation";
import { ShopLoading } from "@/shared/layout/shop-loading";

type Props = { params: Promise<{ storeSlug: string }>; searchParams: Promise<SearchParams> };

async function checkoutData(scope: ShopScope, token: string) {
  const options = { scope, token };
  const cart = await getCart(scope, token);
  if (!canProceed(cart)) return { cart, addresses: [], shipping: [], methods: [], currencies: [] };

  const [addressResult, shipping, available] = await Promise.all([
    laravel<{ address: Address[] }>("addressuser", options),
    shippingOptions(scope),
    laravel<PaymentMethod[]>("paymeth", options),
  ]);
  const addresses = addressResult.address.toSorted((a, b) => b.id - a.id);
  const methods = available.filter((item) => checkoutPaymentCode(item) !== null);
  const currencyResult = methods.some((item) => item.code === "sham_cash")
    ? await laravel<{ data: CurrencyOption[] }>("sham-cash/currencies", options)
    : { data: [] };
  const currencies = currencyResult.data.filter((item) => item.code === "USD" || item.code === "SYP");
  return { cart, addresses, shipping, methods, currencies };
}

async function CheckoutContent({ params, searchParams }: Props) {
  const [{ storeSlug }, query, jar, locale] = await Promise.all([params, searchParams, cookies(), getShopLocale()]);
  const token = jar.get(customerCookie)?.value;
  const branch = query.branch ?? "main";
  if (!isSlug(storeSlug) || !isSlug(branch)) notFound();
  const scope = { store: storeSlug, branch, currency: displayCurrencyCode(query.currency) };
  const destination = customerShopHref(scope, "/checkout");
  if (!token) redirect("/login?" + new URLSearchParams({ continue: destination }));
  const copy = checkoutCopy(locale);

  let data: Awaited<ReturnType<typeof checkoutData>> | undefined;
  try {
    data = await checkoutData(scope, token);
  } catch (error) {
    if (error instanceof LaravelError && error.status === 401) await expireSession(customerCookie, destination);
    if (error instanceof LaravelError && error.status === 404) notFound();
  }
  const known = (values: { id: number }[], candidate: unknown) =>
    values.find(({ id }) => String(id) === candidate)?.id ?? values[0]?.id ?? 0;

  return (
    <>
      <AccountHeader scope={scope} locale={locale} checkoutQuantity={data?.cart.total_quantity ?? 0} />
      <main className="shell checkout-page">
        <Link className="text-link" href={customerShopHref(scope, "/cart")}>{copy.back}</Link>
        <h1>{copy.title}</h1>
        {!data ? <><p className="empty" role="alert">{copy.loadError}</p><AccountRetry locale={locale} /></> : !data.cart.items.length ? (
          <p className="empty">{copy.empty}</p>
        ) : !canProceed(data.cart) ? <p className="notice error" role="alert">{copy.stockError}</p> : (
          <CheckoutForm key={JSON.stringify([scope, data.addresses, locale])} saved={query.saved === "1"}
            items={data.cart.items.map(item => ({
              ...item, product: item.product && { ...item.product, image_url: productImageUrl(item.product.image_url) },
            }))} scope={scope} locale={locale}
            addresses={data.addresses} shipping={data.shipping} methods={data.methods}
            currencies={data.currencies} itemCount={data.cart.total_quantity}
            selection={{ addressId: known(data.addresses, query.address), shippingId: known(data.shipping, query.shipping),
              paymentId: known(data.methods, query.payment), currency: data.currencies.find(({ code }) => code === query.currency)?.code ??
                data.currencies.find(({ code }) => code === "USD")?.code ?? data.currencies[0]?.code ?? "USD" }} />
        )}
      </main>
    </>
  );
}

export default function CheckoutPage(props: Props) {
  return <Suspense fallback={<ShopLoading />}><CheckoutContent {...props} /></Suspense>;
}
