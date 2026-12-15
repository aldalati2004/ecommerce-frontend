import type { ReactNode } from "react";

export type AccountIconName = "overview" | "orders" | "addresses" | "invoices" | "profile" | "payments" | "notifications" | "edit" | "shopping";

const icons: Record<AccountIconName, ReactNode> = {
  overview: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  orders: <><path d="M3 7l9-4 9 4v10l-9 4-9-4V7Zm0 0 9 4 9-4m-9 4v10M7.5 5l9 4" /></>,
  addresses: <><path d="M19 10.5c0 5-7 10-7 10s-7-5-7-10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2.25" /></>,
  invoices: <><path d="M6 3.5h12v17l-3-1.6-3 1.6-3-1.6-3 1.6v-17ZM9 8h6m-6 4h6m-6 4h3" /></>,
  payments: <><rect x="2" y="5" width="20" height="14" rx="3" /><path d="M2 10h20M6 15h3" /></>,
  notifications: <><path d="M18 9a6 6 0 1 0-12 0c0 5-2 5-2 8h16c0-3-2-3-2-8Zm-8 11a2.5 2.5 0 0 0 4 0" /></>,
  edit: <path d="m4 16 12-12a2.83 2.83 0 0 1 4 4L8 20l-5 1 1-5Zm10-10 4 4" />,
  shopping: <><path d="M5 7h14l2 12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2L5 7Z" /><path d="M9 10V6a3 3 0 0 1 6 0v4" /></>,
  profile: <><circle cx="12" cy="8" r="3.5" /><path d="M4.5 20v-1.2a5 5 0 0 1 5-5h5a5 5 0 0 1 5 5V20" /></>,
};

export function AccountIcon({ name }: { name: AccountIconName }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[name]}</svg>;
}
