export function shopHref(store: string, branch?: string, section = "", query = new URLSearchParams()) {
  const params = new URLSearchParams(query);
  if (branch) params.set("branch", branch);
  const suffix = params.toString();
  return "/shop/" + encodeURIComponent(store) + section + (suffix ? "?" + suffix : "");
}

export function isSlug(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value.length <= 64;
}

export function displayCurrencyCode(value: unknown) {
  return typeof value === "string" && /^[A-Z]{3}$/.test(value) ? value : "USD";
}

export function shopReturn(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 450
    || !/^\/shop\/[a-z0-9-]+\/(?:cart|checkout|account|orders(?:\/\d+)?|invoices\/\d+)(?:\?|$)/.test(value)) return undefined;
  const url = new URL(value, "http://localhost");
  const [, , store, ...path] = url.pathname.split("/");
  if (!isSlug(store)) return undefined;
  const rawBranch = url.searchParams.get("branch");
  const currency = displayCurrencyCode(url.searchParams.get("currency"));
  const params = new URLSearchParams({ currency });
  const view = url.searchParams.get("view");
  if (path[0] === "account" && view && ["addresses", "profile", "invoices", "payments", "notifications"].includes(view)) params.set("view", view);
  return shopHref(store, isSlug(rawBranch) ? rawBranch : undefined, "/" + path.join("/"), params);
}

