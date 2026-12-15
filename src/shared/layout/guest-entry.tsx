"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { authPath } from "@/features/store-context/navigation";
import type { ShopLocale } from "@/shared/i18n/locale";
import { shopMessages } from "@/shared/i18n/messages";

// Product option changes update history without reloading the server header.
export function GuestEntry({ destination, locale }: { destination: string; locale: ShopLocale }) {
  const search = useSearchParams();
  const { common } = shopMessages(locale);
  const target = new URL(destination, "http://localhost");
  for (const key of ["variant", "q", "sort", "category", "brand", "price_min", "price_max", "page", "in_stock"]) {
    const value = search.get(key);
    if (value) target.searchParams.set(key, value);
  }
  const next = target.pathname + target.search;
  return <>
    <Link className="button primary" href={authPath("/login", next, false)}>{common.signIn}</Link>
    <Link className="text-link" href={authPath("/shop/register", next, false)}>{common.signUp}</Link>
  </>;
}
