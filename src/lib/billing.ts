import { TERMS_PAID_FEATURES, TOKUSHOHO_ROWS } from "./legal";
import { PRICING_DRAFT } from "./pricing";

export const billingEnabled = () => process.env.NEXT_PUBLIC_BILLING_ENABLED === "1";

// 料金ページと特商法の表記は、必ずそろって公開する。開発環境では準備中でも見られる
export const billingVisible = () => billingEnabled() || process.env.NODE_ENV === "development";

export function billingProblems(rows = TOKUSHOHO_ROWS, terms = TERMS_PAID_FEATURES, draft: boolean = PRICING_DRAFT) {
  const undecided = rows.filter(([, value]) => value.includes("【未定】")).map(([label]) => label);
  return [
    ...(draft ? ["料金ページが試作のまま（src/lib/pricing.ts の PRICING_DRAFT）"] : []),
    ...(undecided.length ? [`特商法の表記が未定のまま: ${undecided.join("、")}（src/lib/legal.ts）`] : []),
    ...(terms.includes("有料の機能はありません")
      ? ["利用規約の第10条が「有料の機能はありません」のまま（src/lib/legal.ts）"]
      : []),
  ];
}

export function assertBillingReady(problems = billingProblems()) {
  if (billingEnabled() && problems.length)
    throw new Error(`NEXT_PUBLIC_BILLING_ENABLED=1 ですが、公開の準備ができていません\n- ${problems.join("\n- ")}`);
}
