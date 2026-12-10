import { Suspense } from "react";
import { Catalog, type SearchParams } from "@/features/catalog/catalog";
import { ShopLoading } from "@/shared/layout/shop-loading";

type Props = {
  params: Promise<{ storeSlug: string; productId: string }>;
  searchParams: Promise<SearchParams>;
};

async function Product({ params, searchParams }: Props) {
  return <Catalog {...await params} searchParams={searchParams} />;
}

export default function ProductPage(props: Props) {
  return (
    <Suspense fallback={<ShopLoading />}>
      <Product {...props} />
    </Suspense>
  );
}
