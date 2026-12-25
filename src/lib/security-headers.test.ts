import { describe, expect, it } from "vitest";
import { contentSecurityPolicy } from "./security-headers";

describe("contentSecurityPolicy", () => {
  it("通信先を接続先の Convex だけに絞る", () => {
    const csp = contentSecurityPolicy("https://abc-1.convex.cloud", false);
    expect(csp).toContain("connect-src 'self' https://abc-1.convex.cloud wss://abc-1.convex.cloud;");
    expect(csp).toContain("frame-ancestors 'none'");
  });

  it("本番では eval を許さない", () => {
    expect(contentSecurityPolicy(undefined, false)).not.toContain("unsafe-eval");
    expect(contentSecurityPolicy(undefined, true)).toContain("unsafe-eval");
  });
});
