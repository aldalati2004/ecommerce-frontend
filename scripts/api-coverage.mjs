import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";

const root = resolve(process.argv[2] ?? "../pro2");
const backend = "3bc8698cd7db837bff0499f719ee503c805132d5";
const frontend = "4c60bcc656d4fafe4ce35cb4f2ddc76ecc5ddf63";
const show = (file) => execFileSync("git", ["-C", root, "show", backend + ":" + file], { encoding: "utf8", maxBuffer: 8_000_000 });
const swagger = JSON.parse(show("storage/api-docs/api-docs.json"));
const baseline = JSON.parse(show("docs/api/contracts/baseline.json")).operations;
const prior = new Map(show("docs/api/frontend-coverage.md").split(/\r?\n/).filter((line) => line.startsWith("| \x60")).map((line) => {
  const columns = line.split("|").slice(1, -1).map((value) => value.trim());
  return [columns[0].replaceAll("\x60", ""), columns];
}));
const source = readdirSync("src", { recursive: true, withFileTypes: true })
  .filter((file) => file.isFile() && /\.(ts|tsx)$/.test(file.name))
  .map((file) => readFileSync(resolve(file.parentPath, file.name), "utf8")).join("\n");

const updated = {
  "DELETE /api/addressuser/{id}": ["account/actions.ts + account page", "customer address confirmation"],
  "GET /api/CartAdmin/{id}": ["panel/operations-registry.ts + operations.tsx", "administrative cart details"],
  "DELETE /api/Cartuser": ["cart/actions.ts + cart-controls.tsx", "clear cart"],
  "PUT /api/Cartuser/{cartItemid}": ["cart/mutations.ts + cart-controls.tsx", "quantity update uses cart item ID"],
  "DELETE /api/Cartuser/{variant_id}": ["cart/mutations.ts + cart-controls.tsx", "removal uses variant ID"],
  "GET /api/invoices/{id}": ["app/shop/[storeSlug]/invoices/[invoiceId]/page.tsx", "authoritative invoice and order items"],
  "GET /api/my-orders/{id}": ["orders detail + order-receipt.tsx", "shipping, returns, historical address"],
  "PATCH /api/my-orders/{id}/cancel": ["checkout/order-actions.ts + order-controls.tsx", "order cancellation"],
  "POST /api/my-orders/{id}/returns": ["checkout/order-actions.ts + order-controls.tsx", "order return request"],
  "GET /api/notifications": ["account/ledger.tsx + panel/operations.tsx", "scoped inbox and pagination"],
  "PATCH /api/notifications/read-all": ["account/actions.ts + operations-actions.ts", "mark all read"],
  "PATCH /api/notifications/{id}/read": ["account/actions.ts + operations-actions.ts", "mark one read"],
  "GET /api/paymentuser": ["account/ledger.tsx + account page", "customer payment history"],
  "DELETE /api/userme": ["account/actions.ts + account page", "customer account closure"],
  "PUT /api/userme": ["account/actions.ts + panel/owner-actions.ts", "profile update and current_password policy"],
  "PATCH /api/payments/{id}/confirm": ["panel/operation-detail.ts + operations-actions.ts", "eligible legacy, cash and Sham Cash confirmation"],
  "POST /api/login": ["auth/actions.ts + auth/session-expired.ts", "workspace login, token policy and retry handling"],
};
const alternate = new Set(["GET /api/publicproductVariants/{productId}", "GET /api/publicproductVariants/{productId}/variant/{variantId}"]);
const runtime = new Map();
if (process.argv[3]) {
  for (const [endpoint, evidence] of Object.entries(JSON.parse(readFileSync(process.argv[3], "utf8")))) runtime.set(endpoint, evidence);
}
function unwrap(schema) {
  return schema?.$ref ? swagger.components?.schemas?.[schema.$ref.split("/").at(-1)] ?? {} : schema ?? {};
}
const safe = (value = "—") => String(value).replaceAll("|", " / ");
const rows = Object.entries(baseline).sort(([a], [b]) => a.localeCompare(b));
const counts = new Map();
const records = rows.map(([key, signature]) => {
  const [method, route] = key.split(" ");
  const op = swagger.paths[route]?.[method.toLowerCase()] ?? {};
  const previous = prior.get(key);
  const fields = Object.values(op.requestBody?.content ?? {}).flatMap((content) => {
    const schema = unwrap(content.schema);
    return Object.keys(schema.properties ?? {}).map((name) => name + (schema.required?.includes(name) ? "*" : ""));
  });
  const params = (op.parameters ?? []).filter((parameter) => parameter.in === "path" || parameter.in === "query")
    .map(({ name, required }) => name + (required ? "*" : ""));
  const outcomes = Object.entries(op.responses ?? {}).filter(([status]) => status >= "200" && status < "300").map(([status, response]) => {
    const schema = Object.values(response.content ?? {})[0]?.schema;
    return status + (schema ? " " + (schema.$ref?.split("/").at(-1) ?? schema.type ?? "schema") : "");
  });
  const error = Object.keys(op.responses ?? {}).filter((status) => Number(status) >= 400);
  const component = updated[key]?.[0] ?? previous?.[5] ?? "—";
  const namespace = route.split("/")[2];
  const known = source.includes(namespace);
  const oldStatus = previous?.[6] ?? "";
  const status = runtime.has(key) ? "INTEGRATED_AND_VERIFIED"
    : alternate.has(key) || oldStatus.includes("غير مطلوب") ? "NOT_APPLICABLE"
    : updated[key] ? "INTEGRATED_NOT_RUNTIME_VERIFIED"
    : oldStatus.includes("بلا UI") ? "MISSING"
    : known && previous ? "INTEGRATED_NOT_RUNTIME_VERIFIED" : "PARTIAL";
  counts.set(status, (counts.get(status) ?? 0) + 1);
  return [key, previous?.[1] ?? signature.middleware?.join(" · "), [...new Set([...params, ...fields])].join(", ") || "—",
    outcomes.join(", ") || "—", error.join(", ") || "—", component, status,
    runtime.get(key) ?? (updated[key]?.[1] ?? (alternate.has(key) ? "Product detail already supplies variants" : "—"))]
    .map(safe).join(" | ");
});
if (records.length !== 159) throw new Error("Unexpected backend operation count " + records.length);
mkdirSync("docs", { recursive: true });
writeFileSync("docs/frontend-api-coverage.md", [
  "# Frontend API coverage",
  "",
  "Backend " + backend + ". Starting frontend " + frontend + ".",
  "Method and path come from the reviewed backend inventory. Scope and permissions follow the backend audit and route middleware. Request fields and documented statuses are read from approved Swagger. An asterisk marks a required field.",
  "Baseline UI references were audited at the starting frontend SHA. This inventory rechecks endpoint namespace references in the current source and explicitly records changed workflows and executed runtime scenarios. A runtime scenario can cover one supported branch of a contract.",
  "Customer operations use the selected X-Store and X-Branch under Laravel’s authorization. Currency comes from the selected storefront context where relevant.",
  "",
  ...[...counts].map(([label, number]) => "- " + label + " · " + number),
  "",
  "| Operation | Access and scope | Request | Success | Errors | Frontend file or workflow | Status | Verification or decision |",
  "| --- | --- | --- | --- | --- | --- | --- | --- |",
  ...records.map((line) => "| " + line + " |"),
  "",
].join("\n"));
