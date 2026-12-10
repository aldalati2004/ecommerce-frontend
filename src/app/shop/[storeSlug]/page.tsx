import { Suspense } from "react";
import { Catalog, type SearchParams } from "@/features/catalog/catalog";
import { ShopLoading } from "@/shared/layout/shop-loading";

async function StoreCatalog({ params, searchParams }: Props) {
  return <Catalog storeSlug={(await params).storeSlug} searchParams={searchParams} />;
}

type Props = {
  params: Promise<{ storeSlug: string }>;
  searchParams: Promise<SearchParams>;
};

export default function StorePage(props: Props) {
  return (
    <Suspense fallback={<ShopLoading />}>
      <StoreCatalog {...props} />
    </Suspense>
  );
}
