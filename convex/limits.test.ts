/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { PLANS } from "../src/lib/plans";

const modules = import.meta.glob("./**/*.ts");
const { assistPerMember, assistPerRoom, judgePerRoom } = PLANS.free;

async function setup() {
  const t = convexTest(schema, modules);
  const host = await t.mutation(internal.rooms.createForTest, {
    hostName: "ホスト",
    title: "決めること",
    theme: "",
    axes: ["軸"],
    tieMode: "roulette",
    collectDeadline: Date.now() + 24 * 3_600_000,
    voteHours: 24,
  });
  const { code, token, memberId } = host;
  const roomId = (await t.run(async (ctx) => (await ctx.db.get(memberId))!.roomId)) as Id<"rooms">;
  return { t, code, token, roomId };
}

const usage = (t: Awaited<ReturnType<typeof setup>>["t"]) =>
  t.run(async (ctx) => (await ctx.db.query("aiUsage").first())?.count ?? 0);

describe("AI の上限", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv("AI_MOCK", "");
    vi.stubEnv("AI_DAILY_LIMIT", "300");
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("1人の上限と、会議全体の上限で止まる", async () => {
    const { t, code, token } = await setup();
    const tokens = [token];
    while (tokens.length < 12) {
      const res = await t.mutation(api.rooms.join, { code, name: "参加者" });
      if ("limited" in res) throw new Error(res.limited);
      tokens.push(res.token);
    }
    let ok = 0;
    for (const token of tokens) {
      for (let i = 0; i < assistPerMember + 1; i++) {
        await t.mutation(internal.engine.claimAssist, { code, token }).then((r) => {
          if (!("limited" in r)) ok++;
        });
      }
      expect(ok).toBeLessThanOrEqual(assistPerMember * (tokens.indexOf(token) + 1));
    }
    expect(ok).toBe(assistPerRoom);
    expect(await usage(t)).toBe(assistPerRoom);
  });

  it("判定は会議ごとの上限で止まり、手動判定に切り替えられる", async () => {
    const { t, roomId } = await setup();
    await t.run((ctx) => ctx.db.patch(roomId, { phase: "judging" }));
    const claim = () => t.mutation(internal.engine.claimAi, { roomId, phase: "judging", round: 1 });
    for (let i = 0; i < judgePerRoom; i++) expect(await claim()).toBe(true);
    expect(await claim()).toBe(false);
    expect(await usage(t)).toBe(judgePerRoom);
    const room = await t.run((ctx) => ctx.db.get(roomId));
    expect(room).toMatchObject({ aiError: "AI_DAILY_LIMIT", aiAttempts: 2 });
  });

  it("処理中のやり直しの連打は断り、止まっているときだけ受け付ける", async () => {
    const { t, code, token, roomId } = await setup();
    await t.run((ctx) => ctx.db.patch(roomId, { phase: "judging" }));
    const retry = () => t.mutation(api.rooms.host, { code, token, action: "retry" });
    await expect(retry()).rejects.toThrow("止まっているときだけ");
    await t.run((ctx) => ctx.db.patch(roomId, { aiAttempts: 2 }));
    await retry();
    await expect(retry()).rejects.toThrow("止まっているときだけ");
  });

  it("サイト全体の上限に達したら、会議の枠が残っていても止まる", async () => {
    vi.stubEnv("AI_DAILY_LIMIT", "1");
    const { t, code, token } = await setup();
    await t.mutation(internal.engine.claimAssist, { code, token });
    expect(await t.mutation(internal.engine.claimAssist, { code, token })).toEqual({
      limited: expect.stringContaining("いまは AI で"),
    });
  });
});
