import Link from "next/link";
import { Suspense, type ComponentProps, type ReactNode } from "react";
import { customerShopHref } from "@/features/account/navigation";
import type { Cart } from "@/features/cart/api";
import { moneyLabel } from "@/features/checkout/copy";
import { laravel, productImageUrl } from "@/shared/api/laravel";
import { latinDigits } from "@/shared/i18n/locale";
import type { CatalogPage, CatalogVariant } from "../catalog";
import { HomeFooter } from "../home/customer-home";
import { CatalogNavigation } from "../catalog-navigation";
import { ProductCard } from "../home/product-card";
import { ProductFulfillment } from "../product-fulfillment";
import { ProductView } from "./product-view";
import { remaining } from "./variants";
import "../home/customer-home.css";
import "./details.css";

type Navigation = ComponentProps<typeof CatalogNavigation>;
type Product = {
  brand?: { name: string; is_active?: boolean } | null;
  category?: { name: string; is_active?: boolean } | null;
};

async function Related({ navigation: { scope, locale }, categoryId, productId, cart }: {
  cart?: Cart | null;
  navigation: Navigation; categoryId: number; productId: number;
}) {
  const query = new URLSearchParams({
    has_inventory: "1", group_by_product: "1", sort: "-id", "filter[category_id]": String(categoryId),
  });
  const page = await laravel<CatalogPage>("publicproductVariants?" + query, { scope }).catch(() => null);
  const products = new Map<number, CatalogVariant>();
  for (const variant of page?.data ?? []) {
    const product = variant.product;
    if (product.id !== productId && product.is_active && product.category_id === categoryId && !products.has(product.id)) {
      products.set(product.id, variant);
    }
    if (products.size === 5) break;
  }
  if (!products.size) return null;
  return <section className="pd-related" aria-labelledby="pd-related-title">
    <h2 id="pd-related-title">{locale === "ar" ? "منتجات مشابهة" : "Related Products"}</h2>
    <div className="product-grid">
      {[...products.values()].map(variant =>
        <ProductCard key={variant.product.id} variant={variant} scope={scope} locale={locale} cart={cart} />)}
    </div>
  </section>;
}

export async function CustomerDetails({ navigation, header, productId, variants, initialId, cart, notice }: {
  navigation: Navigation; header: ReactNode; productId: number; variants: CatalogVariant[];
  initialId?: number; cart?: Cart; notice?: ReactNode;
}) {
  const { locale, scope, categories } = navigation;
  const ar = locale === "ar";
  const home = customerShopHref(scope);
  const lines = new Map(cart?.items.map(item => [item.variant?.id, item]));
  const available = variants.filter(v => v.product.id === productId && v.product.is_active);
  const product = available[0]?.product;
  const details = product && await laravel<Product>("productsPublic/" + productId, { scope }).catch(() => null);
  const categoryId = product?.category_id;
  const category = categories.find(c => c.id === categoryId)?.name
    ?? (details?.category?.is_active ? details.category.name : null);
  const brand = details?.brand && (details.brand.is_active == null || details.brand.is_active)
    ? latinDigits(details.brand.name) : null;
  const name = product && latinDigits(product.name);
  const options = available.map(variant => {
    const { amount, currency } = variant.price_money.local;
    const line = lines.get(variant.id);
    const photos = [variant.product.image_url, ...(variant.product.image_urls ?? [])].map(productImageUrl);
    return {
      id: variant.id, productId, sku: latinDigits(variant.sku || ""), quantity: variant.available_quantity ?? 0,
      price: moneyLabel(amount, currency), amount: String(amount), currency, inCart: line?.quantity ?? 0,
      limit: cart || !navigation.signedIn ? remaining(variant.available_quantity, line) : 0,
      photos: [...new Set(photos.filter((photo): photo is string => !!photo))],
      specs: (variant.specifications ?? []).filter(spec => spec.name?.trim() && spec.value?.trim())
        .map(spec => ({ name: latinDigits(spec.name.trim()), value: latinDigits(spec.value.trim()) })),
    };
  });

  return <div id="store-top" className="market" lang={locale} dir={ar ? "rtl" : "ltr"}>
    <div className="market-bar">
      {header}
      <CatalogNavigation {...navigation} categoryId={categoryId ? String(categoryId) : undefined} />
    </div>
    <main className="shell pd">
      {notice}
      <nav className="pd-path" aria-label={ar ? "مسار المنتج" : "Breadcrumb"}>
        <Link href={home}>{ar ? "الرئيسية" : "Home"}</Link>
        {categoryId && category ? <Link href={customerShopHref(scope, "", { category: String(categoryId) })}>
          <bdi>{latinDigits(category)}</bdi>
        </Link> : null}
        {name && <span aria-current="page"><bdi>{name}</bdi></span>}
      </nav>
      {product ? <>
        <ProductView name={name} brand={brand} category={category ? latinDigits(category) : null}
          description={product.description?.trim() ? latinDigits(product.description) : null}
          options={options} initialId={initialId} scope={scope} locale={locale} cartReady={!!cart || !navigation.signedIn}
          fulfillment={<Suspense fallback={null}><ProductFulfillment scope={scope} locale={locale} /></Suspense>} />
        {categoryId ? <Suspense fallback={null}>
          <Related navigation={navigation} productId={productId} categoryId={categoryId} cart={navigation.signedIn ? cart ?? null : undefined} />
        </Suspense> : null}
      </> : <section className="empty">
        <h1>{ar ? "هذا المنتج غير متاح حالياً" : "This product is unavailable"}</h1>
        <Link href={home} className="text-link">{ar ? "تصفّح المنتجات" : "Browse products"}</Link>
      </section>}
    </main>
    {!navigation.signedIn && <HomeFooter {...navigation} />}
  </div>;
}
