/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { internal } from "./_generated/api";
import { call } from "./ai";
import schema from "./schema";
import { costNano } from "../src/lib/ai-cost";

const create = vi.hoisted(() => vi.fn());
vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    beta = { messages: { create } };
  },
}));

const reply = (text: string, stop_reason = "end_turn") => ({
  model: "claude-haiku-5-5",
  stop_reason,
  content: [
    { type: "thinking", thinking: "" },
    { type: "text", text },
  ],
  usage: { input_tokens: 1200, output_tokens: 800 },
});
const Shape = z.object({ title: z.string() });
const used = { model: "claude-haiku-5-5", input: 1200, output: 800 };

describe("AI の使用量", () => {
  beforeEach(() => create.mockReset());

  it("応答を読み取り、使用量を渡す", async () => {
    create.mockResolvedValue(reply('{"title":"案"}'));
    const onUsage = vi.fn(async () => {});
    expect((await call(Shape, "x", "claude-haiku-5-5", onUsage)).data).toEqual({ title: "案" });
    expect(onUsage).toHaveBeenCalledWith(used);
  });

  it.each([
    ["途中で切れた", reply('{"title":"', "max_tokens"), "長すぎて"],
    ["断られた", reply("", "refusal"), "断りました"],
    ["形が違う", reply('{"name":1}'), "読み取れません"],
  ])("%s応答でも、課金される分を記録してから失敗にする", async (_name, res, error) => {
    create.mockResolvedValue(res);
    const onUsage = vi.fn(async () => {});
    await expect(call(Shape, "x", "claude-haiku-5-5", onUsage)).rejects.toThrow(error);
    expect(onUsage).toHaveBeenCalledWith(used);
  });

  it("費用は公式の単価で計算し、10万トークンを超える入力は高い単価にする", () => {
    expect(costNano("claude-haiku-5-5", 1_000_000 / 10, 0)).toBe(0.01 * 1e9);
    expect(costNano("claude-haiku-5-5", 0, 1_000_000)).toBe(0.5 * 1e9);
    expect(costNano("claude-haiku-5-5", 200_000, 10_000)).toBe((0.1 + 0.025) * 1e9);
    expect(costNano("claude-other", 1, 1)).toBeNull();
  });

  it("用途ごとに積み上げ、単価のないモデルは回数だけ残す", async () => {
    const t = convexTest(schema, import.meta.glob("./**/*.*s"));
    await t.mutation(internal.engine.recordUsage, { kind: "judge", ...used });
    await t.mutation(internal.engine.recordUsage, { kind: "judge", ...used });
    await t.mutation(internal.engine.recordUsage, { kind: "assist", ...used, model: "claude-other" });
    const rows = await t.run((ctx) => ctx.db.query("dailyStats").collect());
    expect(Object.fromEntries(rows.map((r) => [r.key, r.count]))).toEqual({
      "ai:input:judge": 2400,
      "ai:output:judge": 1600,
      "ai:nano:judge": 2 * (1200 * 100 + 800 * 500),
      "ai:input:assist": 1200,
      "ai:output:assist": 800,
      "ai:unpriced": 1,
    });
  });
});
