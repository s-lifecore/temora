/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
const DAY = 24 * 3_600_000;
const START = Date.parse("2027-01-10T15:00:00+09:00");
const at = (jst: string) => vi.setSystemTime(Date.parse(`${jst}+09:00`));

const setup = () => convexTest(schema, modules);
type T = ReturnType<typeof setup>;

const make = (t: T) =>
  t.mutation(internal.rooms.createForTest, {
    hostName: "ホスト",
    title: "決めること",
    theme: "",
    axes: ["軸"],
    tieMode: "manual",
    collectDeadline: START + DAY,
    voteHours: 24,
  });

// 会議を消す処理だけを動かす。締切などの予約はこのテストでは動かさない
async function sweep(t: T) {
  await t.mutation(internal.cleanup.daily, {});
  const jobs = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
  const ids = jobs.filter((j) => j.name.includes("expireRoom")).map((j) => j.args[0].roomId);
  for (const roomId of new Set(ids)) await t.mutation(internal.cleanup.expireRoom, { roomId });
}
const rooms = (t: T) => t.run((ctx) => ctx.db.query("rooms").collect());
const patch = async (t: T, value: Partial<Doc<"rooms">>) => {
  const [room] = await rooms(t);
  await t.run((ctx) => ctx.db.patch(room._id, value));
};

describe("保存期間", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(START);
  });
  afterEach(() => vi.useRealTimers());

  it("決まらなかった会議は、締切の日から90日を過ぎるまで消えない", async () => {
    const t = setup();
    const { code, token } = await make(t);
    await t.mutation(api.rooms.saveIdea, { code, token, title: "案", body: "" });
    const expiresAt = Date.parse("2027-04-12T00:00:00+09:00");
    expect((await t.query(api.rooms.view, { code, token })).room.expiresAt).toBe(expiresAt);
    at("2027-04-11T23:59:59");
    await sweep(t);
    expect(await rooms(t)).toHaveLength(1);
    at("2027-04-12T00:10:00");
    await sweep(t);
    for (const table of ["rooms", "members", "ideas"] as const)
      expect(await t.run((ctx) => ctx.db.query(table).collect())).toEqual([]);
  });

  it("決まった日から90日に数え直す", async () => {
    const t = setup();
    const { code, token } = await make(t);
    await t.mutation(api.rooms.saveIdea, { code, token, title: "案", body: "" });
    const ideaId = (await t.run((ctx) => ctx.db.query("ideas").first()))!._id;
    await patch(t, { phase: "tie", tieIds: [ideaId], shortlist: [ideaId] });
    at("2027-04-01T12:00:00");
    await t.mutation(api.rooms.host, { code, token, action: "pick", ideaId });
    at("2027-06-30T23:59:00");
    await sweep(t);
    expect(await rooms(t)).toHaveLength(1);
    at("2027-07-01T00:10:00");
    await sweep(t);
    expect(await rooms(t)).toHaveLength(0);
  });

  it("承認や意見の締切ができると、その締切から数え直し、決定でも更新する", async () => {
    const t = setup();
    const { code, token } = await make(t);
    await t.mutation(api.rooms.saveIdea, { code, token, title: "案", body: "" });
    const ideaId = (await t.run((ctx) => ctx.db.query("ideas").first()))!._id;
    const { openVoting, applyOutcome } = await import("./model");
    vi.setSystemTime(START + 10 * DAY);
    await t.run(async (ctx) => openVoting(ctx, (await ctx.db.query("rooms").first())!, [{ ideaId, marks: {} }]));
    expect((await rooms(t))[0].expiresAt).toBe(Date.parse("2027-04-22T00:00:00+09:00"));
    vi.setSystemTime(START + 11 * DAY);
    await t.run(async (ctx) => applyOutcome(ctx, (await ctx.db.query("rooms").first())!, { kind: "retry" }));
    expect((await rooms(t))[0].expiresAt).toBe(Date.parse("2027-04-23T00:00:00+09:00"));
    for (const [n, outcome] of [
      [20, { kind: "decided", ideaId, by: "approval" }],
      [21, { kind: "tie", ids: [ideaId], by: "most" }],
    ] as const) {
      vi.setSystemTime(START + n * DAY);
      await patch(t, { tieMode: "roulette" });
      await t.run(async (ctx) =>
        applyOutcome(ctx, (await ctx.db.query("rooms").first())!, outcome as Parameters<typeof applyOutcome>[2]),
      );
      const [room] = await rooms(t);
      expect(room.phase).toBe("decided");
      expect(room.expiresAt).toBe(Date.parse("2027-01-11T00:00:00+09:00") + (n + 90) * DAY);
    }
  });

  it("期限のない古い会議は、何年前のものでもすぐには消さず、その日から90日残す", async () => {
    const t = setup();
    await make(t);
    await patch(t, { expiresAt: undefined, phase: "decided" });
    at("2029-01-01T00:10:00");
    await sweep(t);
    await sweep(t);
    expect((await rooms(t))[0].expiresAt).toBe(Date.parse("2029-04-02T00:00:00+09:00"));
  });

  it("消す予約のあとで期限が延びた会議は消さない", async () => {
    const t = setup();
    await make(t);
    const [room] = await rooms(t);
    await patch(t, { expiresAt: Date.now() + 60_000 });
    await t.mutation(internal.cleanup.expireRoom, { roomId: room._id });
    expect(await rooms(t)).toHaveLength(1);
  });

  it("お問い合わせは、対応済みで期限を過ぎたものだけを消す", async () => {
    const t = setup();
    const base = { kind: "question" as const, email: "a@example.com" };
    await t.run(async (ctx) => {
      await ctx.db.insert("inquiries", { ...base, message: "未対応", done: false });
      await ctx.db.insert("inquiries", { ...base, message: "未対応に戻した", done: false, expiresAt: 1 });
      await ctx.db.insert("inquiries", { ...base, message: "期限なし", done: true });
      await ctx.db.insert("inquiries", { ...base, message: "期限前", done: true, expiresAt: START + 60_000 });
      await ctx.db.insert("inquiries", { ...base, message: "期限切れ", done: true, expiresAt: START });
    });
    await sweep(t);
    const left = await t.run((ctx) => ctx.db.query("inquiries").collect());
    expect(left.map((i) => i.message)).toEqual(["未対応", "未対応に戻した", "期限なし", "期限前"]);
    expect(left[2].expiresAt).toBe(Date.parse("2028-01-11T00:00:00+09:00"));
  });
});
