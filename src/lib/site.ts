import { OG_TEXT } from "@/app/og-text";

export const SITE_NAME = "Temora";
export { OPERATOR } from "./operator";
export const SITE_TITLE = "Temora（テモラ）｜アイデアを持ち寄って、みんなでテーマを決める";
export const SITE_DESCRIPTION =
  "各自が案と譲れない条件を出すと、AI が全案を同じ基準で ○△✕ に照らします。候補を最大3つに絞り、どれにするかは全員の承認で決めます。集まれなくても、締切が来たら自動で進みます。ハッカソンや勉強会、サークルのテーマ決めに。";

// openGraph はページ側で書くと丸ごと上書きされるので、共通の項目をここから展開して使う
export const OPEN_GRAPH = {
  type: "website" as const,
  siteName: SITE_NAME,
  locale: "ja_JP",
  images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: OG_TEXT.alt, type: "image/png" }],
};

const fallback = "https://temora.lifecore.jp";

export function siteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!raw) return fallback;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || url.hostname === "localhost" ? url.origin : fallback;
  } catch {
    return fallback;
  }
}

export function pageMetadata(path: string, title: string, description: string) {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { ...OPEN_GRAPH, url: path, title: `${title}｜${SITE_NAME}`, description },
    twitter: { card: "summary_large_image" as const, title: `${title}｜${SITE_NAME}`, description },
  };
}
