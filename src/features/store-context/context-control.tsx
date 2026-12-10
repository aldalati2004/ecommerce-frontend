import { accountCopy } from "@/features/account/copy";
import { ShopPopover } from "@/shared/layout/shop-popover";
import { ContextPicker } from "./context-picker";
import type { ComponentProps } from "react";

export function ContextControl(props: ComponentProps<typeof ContextPicker>) {
  const { stores, branches, scope, locale } = props;
  const store = stores.find(({ slug }) => slug === scope.store)?.name;
  const branch = branches.find(({ slug }) => slug === scope.branch)?.name;
  return <ShopPopover className="customer-context" closeOnChange summary={
    <span className="customer-context-label">
      <span className="visually-hidden">{accountCopy(locale).context}</span>
      <span className="customer-context-value"><bdi>{store}</bdi> · <bdi>{branch}</bdi> · <bdi>{scope.currency ?? "USD"}</bdi></span>
      <span className="shop-menu-chevron" aria-hidden="true" />
    </span>
  }>
    <ContextPicker {...props} keepCurrency />
  </ShopPopover>;
}
