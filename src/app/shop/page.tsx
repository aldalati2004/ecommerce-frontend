import { Suspense } from "react";
import { Catalog, type SearchParams } from "@/features/catalog/catalog";
import { ShopLoading } from "@/shared/layout/shop-loading";

export default function ShopPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <Suspense fallback={<ShopLoading />}>
      <Catalog searchParams={searchParams} />
    </Suspense>
  );
}
