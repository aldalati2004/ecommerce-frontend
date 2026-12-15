import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { accountHref, customerShopHref } from "@/features/account/navigation";
import { customerCookie } from "@/features/auth/session";
import { expireSession, sessionLogin } from "@/features/auth/session-expired";
import type { SearchParams } from "@/features/catalog/catalog";
import { checkoutCopy } from "@/features/checkout/copy";
import { OrderReceipt } from "@/features/checkout/order-receipt";
import type { CustomerOrder, Invoice } from "@/features/checkout/order-types";
import { displayCurrencyCode, isSlug } from "@/features/store-context/navigation";
import { laravel, LaravelError } from "@/shared/api/laravel";
import { isRecord } from "@/shared/api/http-error";
import { getShopLocale } from "@/shared/i18n/current-locale";
import { AccountHeader } from "@/features/account/account-header";
import { ShopLoading } from "@/shared/layout/shop-loading";

type Props = { params: Promise<{ storeSlug: string; invoiceId: string }>; searchParams: Promise<SearchParams> };
type InvoiceDetail = Invoice & { sale_order_id: number; sale_order: { address: CustomerOrder["address"] } | null };

async function InvoiceContent({ params, searchParams }: Props) {
  const [{ storeSlug, invoiceId }, query, jar, locale] = await Promise.all([params, searchParams, cookies(), getShopLocale()]);
  const branch = query.branch ?? "main";
  if (!isSlug(storeSlug) || !isSlug(branch) || !/^[1-9]\d{0,14}$/.test(invoiceId)) notFound();
  const scope = { store: storeSlug, branch, currency: displayCurrencyCode(query.currency) };
  const destination = customerShopHref(scope, "/invoices/" + invoiceId);
  const token = jar.get(customerCookie)?.value;
  if (!token) redirect(sessionLogin(destination));
  const copy = checkoutCopy(locale);
  let invoice: InvoiceDetail | null = null;
  let order: CustomerOrder | null = null;
  try {
    invoice = await laravel<InvoiceDetail>("invoices/" + invoiceId, { token, scope,
      validate: (value) => isRecord(value) && Number.isSafeInteger(value.sale_order_id) && typeof value.invoice_number === "string",
    });
    order = await laravel<CustomerOrder>("my-orders/" + invoice.sale_order_id, { token, scope,
      validate: (value) => isRecord(value) && Array.isArray(value.sale_order_items),
    });
  } catch (error) {
    if (error instanceof LaravelError && error.status === 401) await expireSession(customerCookie, destination);
    if (error instanceof LaravelError && error.status === 404 && !invoice) notFound();
  }
  return <>
    <AccountHeader scope={scope} locale={locale} />
    <main className="shell checkout-page" lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}>
      <Link href={accountHref(scope, "invoices")} className="text-link">{locale === "ar" ? "العودة للفواتير" : "Back to invoices"}</Link>
      {invoice && <><h1>{copy.invoice} <bdi>{invoice.invoice_number}</bdi></h1>
        <Link href={customerShopHref(scope, "/orders/" + invoice.sale_order_id)} className="text-link">
          {copy.orderTitle(String(invoice.sale_order_id))}
        </Link></>}
      {invoice && order ? <OrderReceipt order={{ ...order, address: invoice.sale_order?.address ?? null }} invoice={invoice} locale={locale} />
        : <p className="notice error" role="alert">{copy.loadError}</p>}
    </main>
  </>;
}

export default function InvoicePage(props: Props) {
  return <Suspense fallback={<ShopLoading />}><InvoiceContent {...props} /></Suspense>;
}
