function convexSources(raw: string | undefined): string {
  try {
    const { origin, host, protocol } = new URL(raw ?? "");
    return `${origin} ${protocol === "https:" ? "wss" : "ws"}://${host}`;
  } catch {
    return "https://*.convex.cloud wss://*.convex.cloud";
  }
}

// ページを事前生成しているので nonce は使えず、script-src に 'unsafe-inline' が要る。
// その代わり、読み込み元・通信先・埋め込みを自分のサイトと Convex だけに絞る
export function contentSecurityPolicy(convexUrl: string | undefined, dev: boolean): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self' ${convexSources(convexUrl)}${dev ? " ws:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export function securityHeaders(convexUrl: string | undefined, dev: boolean) {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy(convexUrl, dev) },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  ];
}
