// 単価は 1トークンあたりのナノドル（$0.10 / 100万トークン = 100）。2026-12-25 に公式の料金表で確認
// https://platform.claude.com/docs/en/about-claude/pricing
const HAIKU_5_5 = { short: { input: 100, output: 500 }, long: { input: 500, output: 2500 }, longOver: 100_000 };

// docs/billing-readiness.md と同じ換算
export const YEN_PER_DOLLAR = 162;

export const nanoToYen = (nano: number) => (nano / 1e9) * YEN_PER_DOLLAR;

export function costNano(model: string, input: number, output: number): number | null {
  if (!model.startsWith("claude-haiku-5-5")) return null;
  const price = input > HAIKU_5_5.longOver ? HAIKU_5_5.long : HAIKU_5_5.short;
  return input * price.input + output * price.output;
}
