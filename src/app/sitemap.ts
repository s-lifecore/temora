import type { MetadataRoute } from "next";
import { billingEnabled } from "@/lib/billing";
import { siteUrl } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  return [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/support`, changeFrequency: "monthly", priority: 0.5 },
    ...["contact", "terms", "privacy", ...(billingEnabled() ? ["pricing", "tokushoho"] : [])].map((path) => ({
      url: `${base}/${path}`,
      changeFrequency: "yearly" as const,
      priority: 0.3,
    })),
  ];
}
