import { Suspense } from "react";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AddressForm, ConfirmAccountAction, PasswordForm, ProfileForm } from "@/features/account/forms";
import { closeCustomerAccount, removeAddress } from "@/features/account/actions";
import { expireSession } from "@/features/auth/session-expired";
import { accountCopy } from "@/features/account/copy";
import { customerProfile, type AccountInvoice, type OrderSummary } from "@/features/account/data";
import { AccountIcon, type AccountIconName } from "@/features/account/icons";
import { accountHref, customerShopHref, type AccountView } from "@/features/account/navigation";
import { RecentOrders } from "@/features/account/recent-orders";
import { AccountRetry } from "@/features/account/retry";
import { NotificationInbox, PaymentHistory, type NotificationPage, type PaymentEntry } from "@/features/account/ledger";
import { isRecord } from "@/shared/api/http-error";
import { customerCookie } from "@/features/auth/session";
import type { SearchParams } from "@/features/catalog/catalog";
import { checkoutCopy } from "@/features/checkout/copy";
import type { Address } from "@/features/checkout/types";
import { ContextControl } from "@/features/store-context/context-control";
import type { StoreOption } from "@/features/store-context/context-picker";
import { displayCurrencyCode, isSlug } from "@/features/store-context/navigation";
import { laravel, LaravelError, type ShopScope } from "@/shared/api/laravel";
import { getShopLocale } from "@/shared/i18n/current-locale";
import { displayDate, displayQuantity, latinDigits, type ShopLocale } from "@/shared/i18n/locale";
import { ShopHeader } from "@/shared/layout/shop-header";
import { ShopLoading } from "@/shared/layout/shop-loading";

type Props = { params: Promise<{ storeSlug: string }>; searchParams: Promise<SearchParams> };

async function accountContext(scope: ShopScope) {
  const stores = await laravel<StoreOption[]>("stores");
  const store = stores.find(({ slug }) => slug === scope.store);
  if (!store) return null;
  const [branches, currencies] = await Promise.all([
    laravel<StoreOption[]>("stores/" + store.id + "/branches"),
    laravel<{ data: { code: string }[] }>("currencies", { scope }),
  ]);
  return { stores, store, branches, currencies: [...new Set(["USD", ...currencies.data.map(({ code }) => code)])] };
}

function AddressList({ addresses, scope, locale }: { addresses: Address[] | null; scope: ShopScope; locale: ShopLocale }) {
  const copy = accountCopy(locale);
  const { addAddress } = checkoutCopy(locale);
  return <section className="customer-account-card account-section" aria-labelledby="account-address-title">
    <h2 id="account-address-title">{copy.addresses}</h2>
    {addresses === null ? <><p className="notice error" role="alert">{copy.addressesError}</p><AccountRetry locale={locale} /></> : <>
      {addresses.length > 0 ? <ul className="account-address-list">
        {addresses.map((address) => <li key={address.id}>
          <strong><bdi>{address.address_line}</bdi></strong>
          <p className="muted"><bdi>{address.city}</bdi> · <bdi>{address.country}</bdi> · <bdi>{latinDigits(address.postal_code)}</bdi></p>
          <details>
            <summary>{copy.editAddress}</summary>
            <AddressForm scope={scope} locale={locale} address={address} />
          </details>
          <ConfirmAccountAction locale={locale} action={removeAddress.bind(null, scope, address.id)}
            label={locale === "ar" ? "حذف العنوان" : "Delete address"}
            message={locale === "ar" ? "ينحذف العنوان من عناوينك المحفوظة." : "Remove this address from your saved addresses."} />
        </li>)}
      </ul> : <p className="muted">{copy.noAddresses}</p>}
      <details className="account-add-address">
        <summary>{addAddress}</summary>
        <AddressForm scope={scope} locale={locale} />
      </details>
    </>}
  </section>;
}

function InvoiceList({ invoices, scope, locale }: { invoices: AccountInvoice[] | null; scope: ShopScope; locale: ShopLocale }) {
  const copy = accountCopy(locale);
  return <section className="customer-account-card account-section" aria-labelledby="account-invoice-title">
    <h2 id="account-invoice-title">{copy.invoices}</h2>
    {invoices === null ? <><p role="alert">{copy.invoiceError}</p><AccountRetry locale={locale} /></> :
      invoices.length ? <ul className="account-invoice-list">
        {invoices.map((invoice) => <li key={invoice.id}>
          <div><strong><bdi dir="ltr">{latinDigits(invoice.invoice_number)}</bdi></strong>
            {invoice.issued_at && <p className="muted">{displayDate(invoice.issued_at, locale)}</p>}</div>
          <Link className="button secondary" href={customerShopHref(scope, "/invoices/" + invoice.id)}>{copy.invoiceView}</Link>
        </li>)}
      </ul> : <p className="muted">{copy.noInvoices}</p>}
  </section>;
}

async function AccountContent({ params, searchParams }: Props) {
  const [{ storeSlug }, query, jar, locale] = await Promise.all([params, searchParams, cookies(), getShopLocale()]);
  const branch = query.branch ?? "main";
  if (!isSlug(storeSlug) || !isSlug(branch)) notFound();
  const view: AccountView = query.view === "addresses" || query.view === "profile" || query.view === "invoices"
    || query.view === "payments" || query.view === "notifications" ? query.view : "overview";
  const scope = { store: storeSlug, branch, currency: displayCurrencyCode(query.currency) };
  const login = "/login?" + new URLSearchParams({ continue: accountHref(scope, view) });
  const token = jar.get(customerCookie)?.value;
  if (!token) redirect(login);

  const options = { scope, token };
  const page = typeof query.page === "string" && /^[1-9]\d{0,6}$/.test(query.page) ? query.page : "1";
  const recover = async (failure: unknown) => {
    if (failure instanceof LaravelError && failure.status === 401) await expireSession(customerCookie, accountHref(scope, view));
    return null;
  };
  const [{ profile, error }, addresses, orders, invoices, context, payments, notifications] = await Promise.all([
    customerProfile(token, scope.store, scope.branch, scope.currency)
      .then((profile) => ({ profile, error: null }), (error: unknown) => ({ profile: null, error })),
    view === "overview" || view === "addresses" ? laravel<{ address: Address[] }>("addressuser", options).then((value) => value.address).catch(() => null) : null,
    view === "overview" ? laravel<OrderSummary[]>("my-orders", options)
      .then((value) => value.toSorted((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? "") || b.id - a.id).slice(0, 3)).catch(() => null) : null,
    view === "overview" || view === "invoices" ? laravel<AccountInvoice[]>("invoices", options)
      .then((value) => value.toSorted((a, b) => (b.issued_at ?? "").localeCompare(a.issued_at ?? "") || b.id - a.id)).catch(() => null) : null,
    accountContext(scope).catch(() => null),
    view === "payments" ? laravel<{ payment: PaymentEntry[] }>("paymentuser", {
      ...options, validate: (value) => isRecord(value) && Array.isArray(value.payment),
    }).then(({ payment }) => payment).catch(recover) : null,
    view === "notifications" ? laravel<NotificationPage>("notifications?page=" + page, {
      ...options, validate: (value) => isRecord(value) && Array.isArray(value.data) && Number.isSafeInteger(value.unread_count),
    }).catch(recover) : null,
  ]);
  if (error instanceof LaravelError) {
    if (error.status === 401) await expireSession(customerCookie, accountHref(scope, view));
    if (error.status === 404) notFound();
  }
  const fullName = profile ? [profile.f_name, profile.l_name].filter(Boolean).join(" ") : "";
  const initials = profile ? [profile.f_name, profile.l_name].filter(Boolean).map((name) => [...name.trim()][0]).join("").toLocaleUpperCase(locale) : "";
  const copy = accountCopy(locale);
  const deletable = profile?.roles?.some(({ name }) => name === "user")
    && !profile.roles.some(({ name }) => ["admin", "super_admin", "store_staff", "branch_manager", "branch_accountant"].includes(name));
  const sections: { key: AccountView | "orders"; name: string; href: string; icon: AccountIconName }[] = [
    { key: "overview", name: copy.overview, href: accountHref(scope), icon: "overview" },
    { key: "orders", name: copy.orders, href: customerShopHref(scope, "/orders"), icon: "orders" },
    { key: "addresses", name: copy.addresses, href: accountHref(scope, "addresses"), icon: "addresses" },
    { key: "invoices", name: copy.invoices, href: accountHref(scope, "invoices"), icon: "invoices" },
    { key: "payments", name: locale === "ar" ? "المدفوعات" : "Payments", href: accountHref(scope, "payments"), icon: "invoices" },
    { key: "notifications", name: locale === "ar" ? "الإشعارات" : "Notifications", href: accountHref(scope, "notifications"), icon: "overview" },
    { key: "profile", name: copy.profile, href: accountHref(scope, "profile"), icon: "profile" },
  ];
  const shortcuts = [
    { key: "addresses" as const, label: copy.addresses, detail: addresses === null ? null : copy.addressCount + " · " + displayQuantity(addresses.length, locale) },
    { key: "invoices" as const, label: copy.invoices, detail: invoices === null ? null : invoices[0] ? copy.lastInvoice + " · " + latinDigits(invoices[0].invoice_number) : copy.noInvoices },
    { key: "profile" as const, label: copy.profile, detail: copy.edit },
  ];

  return <>
    <ShopHeader scope={scope} name={context?.store.name} signedIn locale={locale} search={{ value: "" }}
      context={context && <ContextControl stores={context.stores} branches={context.branches} currencies={context.currencies}
        scope={scope} section="/account" storeSection="/account" locale={locale} />} />
    <main className="shell customer-account" data-view={view} lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}>
      <div className="account-layout">
        <aside className="account-sidebar">
          <div className="account-identity">
            <span className="account-avatar" aria-hidden="true">{initials || <AccountIcon name="profile" />}</span>
            <div className="account-identity-content">
              <h1>{fullName ? <>{copy.welcome}{locale === "ar" ? "، " : ", "}<bdi>{fullName}</bdi></> : copy.title}</h1>
              {profile && view !== "profile" && <Link className="text-link" href={accountHref(scope, "profile")}>{copy.edit}</Link>}
            </div>
          </div>
          <nav aria-label={copy.title}>
            {sections.map((section) => <Link key={section.key} href={section.href} aria-current={section.key === view ? "page" : undefined}>
              <AccountIcon name={section.icon} /><span>{section.name}</span>
            </Link>)}
          </nav>
        </aside>
        <div className="account-content">
          {view === "overview" && <>
            <RecentOrders orders={orders} scope={scope} token={token} locale={locale} />
            <nav className="account-shortcuts" aria-label={copy.overview}>
              {shortcuts.map((shortcut) => <Link key={shortcut.key} href={accountHref(scope, shortcut.key)} className="account-shortcut">
                <span className="account-shortcut-icon"><AccountIcon name={shortcut.key} /></span>
                <span><strong>{shortcut.label}</strong>{shortcut.detail && <small><bdi>{shortcut.detail}</bdi></small>}</span>
                <span className="account-link-arrow" aria-hidden="true" />
              </Link>)}
            </nav>
          </>}
          {view === "profile" && <section className="customer-account-card account-section" aria-labelledby="account-profile-title">
            <h2 id="account-profile-title">{copy.profile}</h2>
            {profile ? <>
              <ProfileForm key={JSON.stringify([profile.f_name, profile.l_name, profile.email, profile.phone])} scope={scope} locale={locale} profile={profile} />
              <h3>{locale === "ar" ? "كلمة المرور" : "Password"}</h3>
              <PasswordForm scope={scope} locale={locale} />
              {deletable && <section className="account-danger">
                <h3>{locale === "ar" ? "إغلاق الحساب" : "Close account"}</h3>
                <ConfirmAccountAction locale={locale} action={closeCustomerAccount.bind(null, scope)}
                  label={locale === "ar" ? "إغلاق حسابي" : "Close my account"}
                  message={locale === "ar" ? "ينغلق الحساب وتتوقف إمكانية الدخول. يحتفظ المتجر بسجل الطلبات." : "Your account will be closed and sign-in will stop. The store retains order records."} />
              </section>}
            </> : <p className="notice error" role="alert">{error instanceof LaravelError && error.status === 403
              ? (locale === "ar" ? "الحساب لا يستطيع الوصول ضمن هذا النطاق." : "This account cannot access this scope.") : copy.profileError}</p>}
          </section>}
          {view === "addresses" && <AddressList addresses={addresses} scope={scope} locale={locale} />}
          {view === "invoices" && <InvoiceList invoices={invoices} scope={scope} locale={locale} />}
          {view === "payments" && <PaymentHistory data={payments} scope={scope} locale={locale} />}
          {view === "notifications" && <NotificationInbox data={notifications} scope={scope} locale={locale} />}
        </div>
      </div>
    </main>
  </>;
}

export default function AccountPage(props: Props) {
  return <Suspense fallback={<ShopLoading />}><AccountContent {...props} /></Suspense>;
}

