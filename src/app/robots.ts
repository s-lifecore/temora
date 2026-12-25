import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

// 会議（/r/）は noindex で検索から外している。robots.txt で全体を止めると、noindex が読まれず URL だけ
// 検索に載ったり、X などの共有カードが出なくなったりするので、止めるのは AI の学習・検索用だけにする
const AI_BOTS = [
  "GPTBot",
  "OAI-SearchBot",
  "ClaudeBot",
  "Claude-SearchBot",
  "Google-Extended",
  "Applebot-Extended",
  "PerplexityBot",
  "CCBot",
  "Bytespider",
  "Amazonbot",
  "meta-externalagent",
];

export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    rules: [
      { userAgent: "*", allow: "/" },
      { userAgent: AI_BOTS, allow: "/", disallow: "/r/" },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
