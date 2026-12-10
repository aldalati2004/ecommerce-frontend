import type { ReactNode } from "react";

export type AccountIconName = "overview" | "orders" | "addresses" | "invoices" | "profile";

const icons: Record<AccountIconName, ReactNode> = {
  overview: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  orders: <><path d="M3 7l9-4 9 4v10l-9 4-9-4V7Zm0 0 9 4 9-4m-9 4v10M7.5 5l9 4" /></>,
  addresses: <><path d="M19 10.5c0 5-7 10-7 10s-7-5-7-10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2.25" /></>,
  invoices: <><path d="M6 3.5h12v17l-3-1.6-3 1.6-3-1.6-3 1.6v-17ZM9 8h6m-6 4h6m-6 4h3" /></>,
  profile: <><circle cx="12" cy="8" r="3.5" /><path d="M4.5 20v-1.2a5 5 0 0 1 5-5h5a5 5 0 0 1 5 5V20" /></>,
};

export function AccountIcon({ name }: { name: AccountIconName }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[name]}</svg>;
}
