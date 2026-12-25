import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { assertBillingReady } from "./src/lib/billing";
import { securityHeaders } from "./src/lib/security-headers";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  headers: () => [
    {
      source: "/:path*",
      headers: securityHeaders(process.env.NEXT_PUBLIC_CONVEX_URL, process.env.NODE_ENV === "development"),
    },
    { source: "/me", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    { source: "/admin", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    // 会議コードは招待の鍵なので、外部サイトに URL を渡さない
    {
      source: "/r/:path*",
      headers: [
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
        { key: "Referrer-Policy", value: "no-referrer" },
      ],
    },
  ],
  turbopack: {
    root: import.meta.dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default function config(phase: string): NextConfig {
  if (phase === PHASE_PRODUCTION_BUILD) assertBillingReady();
  return nextConfig;
}
