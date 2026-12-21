import { createServer } from "node:http";

const origin = new URL(process.env.E2E_BACKEND_URL ?? "http://127.0.0.1:8189/api");
if (origin.hostname !== "127.0.0.1" || origin.protocol !== "http:" || origin.username || origin.password) {
  throw new Error("The test proxy requires a loopback Laravel fixture.");
}

let mode = "healthy";
let checkoutAttempts = 0;
const referenceAttempts = new Map();
const referenceForwards = new Map();
const referenceStatuses = new Map();
let releaseReference;
const json = (out, status, value, headers = {}) => {
  out.writeHead(status, { "content-type": "application/json", ...headers });
  out.end(JSON.stringify(value));
};

createServer(async (request, out) => {
  const url = new URL(request.url ?? "/", "http://127.0.0.1:8192");
  if (url.pathname === "/__fixture") {
    const requested = url.searchParams.get("mode");
    if (request.method === "POST" && ["healthy", "payment-outage", "order-outage", "read-outage", "checkout-timeout", "login-limited", "reference-delay"].includes(requested)) {
      releaseReference?.();
      mode = requested;
      checkoutAttempts = 0;
    }
    const order = url.searchParams.get("order");
    return json(out, 200, { mode, checkoutAttempts, referenceAttempts: referenceAttempts.get(order) ?? 0,
      referenceForwards: referenceForwards.get(order) ?? 0, referenceStatuses: referenceStatuses.get(order) ?? [] });
  }
  if (!url.pathname.startsWith("/api/")) return json(out, 404, {});
  const reference = /^\/api\/my-orders\/(\d+)\/sham-cash\/reference$/.exec(url.pathname);
  if (request.method === "POST" && reference) {
    referenceAttempts.set(reference[1], (referenceAttempts.get(reference[1]) ?? 0) + 1);
  }
  if (mode === "order-outage" && request.method === "GET" && /^\/api\/my-orders\/\d+$/.test(url.pathname)) {
    return json(out, 503, { message: "Synthetic order outage" });
  }
  if (mode === "payment-outage" && request.method === "GET" &&
    (url.pathname === "/api/paymentuser" || /^\/api\/my-orders\/\d+\/sham-cash$/.test(url.pathname))) {
    return json(out, 503, { message: "Synthetic payment diagnostic" });
  }
  if (mode === "read-outage" && request.method === "GET" && url.pathname === "/api/userme") {
    return json(out, 503, { message: "Synthetic internal diagnostic" });
  }
  if (mode === "login-limited" && request.method === "POST" && url.pathname === "/api/login") {
    return json(out, 429, { message: "Too many requests" }, { "retry-after": "3" });
  }

  try {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const headers = new Headers();
    for (const [key, value] of Object.entries(request.headers)) {
      if (typeof value === "string" && !["host", "connection", "content-length"].includes(key)) headers.set(key, value);
    }
    const hold = mode === "checkout-timeout" && request.method === "POST" && url.pathname === "/api/saleOrder";
    if (hold) checkoutAttempts++;
    if (request.method === "POST" && reference) {
      // Simulate a write still in flight after the caller has timed out. Forward it just once.
      if (mode === "reference-delay" && !releaseReference) {
        await new Promise(resolve => {
          const timer = setTimeout(() => releaseReference?.(), 30000);
          releaseReference = () => {
            clearTimeout(timer);
            releaseReference = undefined;
            resolve();
          };
        });
      }
      referenceForwards.set(reference[1], (referenceForwards.get(reference[1]) ?? 0) + 1);
    }
    const upstream = await fetch(origin.origin + url.pathname + url.search, {
      method: request.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined,
      redirect: "manual",
    });
    const bytes = Buffer.from(await upstream.arrayBuffer());
    if (request.method === "POST" && reference) {
      referenceStatuses.set(reference[1], [...(referenceStatuses.get(reference[1]) ?? []), upstream.status]);
    }
    if (hold) await new Promise((done) => setTimeout(done, 10_000));
    if (out.destroyed) return;
    const reply = {};
    for (const [key, value] of upstream.headers) {
      if (!["content-encoding", "content-length", "transfer-encoding"].includes(key)) reply[key] = value;
    }
    out.writeHead(upstream.status, reply);
    out.end(bytes);
  } catch {
    if (!out.destroyed && !out.headersSent) json(out, 502, { message: "Test upstream unavailable" });
  }
}).listen(8192, "127.0.0.1");
