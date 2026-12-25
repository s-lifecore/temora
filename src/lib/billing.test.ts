import { afterEach, describe, expect, it, vi } from "vitest";
import { assertBillingReady, billingProblems, billingVisible } from "./billing";

describe("課金のスイッチ", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("本番では 1 のときだけ公開し、応援の URL には影響されない", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SUPPORT_URL", "https://example.com");
    for (const v of [undefined, "", "0", "true"]) {
      vi.stubEnv("NEXT_PUBLIC_BILLING_ENABLED", v);
      expect(billingVisible()).toBe(false);
    }
    vi.stubEnv("NEXT_PUBLIC_BILLING_ENABLED", "1");
    expect(billingVisible()).toBe(true);
  });

  it("試作・未定・古い規約のどれが残っていても見つける", () => {
    const rows: [string, string][] = [["支払い方法", "カード"]];
    expect(billingProblems(rows, "有料の機能の条件", false)).toEqual([]);
    expect(billingProblems(rows, "有料の機能の条件", true)).toHaveLength(1);
    expect(billingProblems([["支払い方法", "【未定】カード"]], "有料の機能の条件", false)[0]).toContain("支払い方法");
    expect(billingProblems(rows, "有料の機能はありません", false)[0]).toContain("第10条");
  });

  it("準備ができていないままスイッチを入れると止まる", () => {
    vi.stubEnv("NEXT_PUBLIC_BILLING_ENABLED", "");
    expect(() => assertBillingReady(["未定"])).not.toThrow();
    vi.stubEnv("NEXT_PUBLIC_BILLING_ENABLED", "1");
    expect(() => assertBillingReady(["未定"])).toThrow("公開の準備ができていません");
    expect(() => assertBillingReady([])).not.toThrow();
  });
});
