import { ownerPath } from "@/features/auth/session";

export type DirectoryFilter = {
  q: string;
  pending: boolean;
  page: number;
  period: "today" | "7d" | "30d";
  currency: "USD" | "SYP";
};

export function directoryHref(filter: DirectoryFilter, view: { store?: number; editor?: "edit" | "manager"; create?: boolean; focus?: string; done?: "created" | "manager" } = {}) {
  const query = new URLSearchParams({ view: view.create ? "create" : "stores", period: filter.period, currency: filter.currency });
  if (filter.q) query.set("q", filter.q);
  if (filter.pending) query.set("manager", "pending");
  if (filter.page > 1) query.set("page", String(filter.page));
  if (view.store) query.set("store", String(view.store));
  if (view.editor === "edit") query.set("editor", view.editor);
  if (view.done) query.set("done", view.done);
  return ownerPath + "?" + query + (view.focus ? "#" + view.focus : "");
}
