import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
  async headers() {
    const headers = [{ key: "Cache-Control", value: "private, no-store" }];
    return [{ source: "/panel/:path*", headers }, { source: "/shop/:store/:section(account|cart|checkout|orders|invoices)/:rest*", headers }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
