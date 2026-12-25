/// <reference types="vite/client" />
import { registerCore, sessionIdentity } from "@convex-dev/auth/test";
import { registerGoogleOauth } from "@convex-dev/auth/components/google/test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, components } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
const DAY = 24 * 3_600_000;

const setup = () => {
  const t = convexTest(schema, modules);
  registerCore(t);
  registerGoogleOauth(t);
  rateLimiter.register(t);
  return t;
};
type T = ReturnType<typeof setup>;

async function signUp(t: T, providerAccountId: string) {
  const userId = await t.run((ctx) => ctx.db.insert("users", { name: providerAccountId }));
  const tokens = await t.run(async (ctx) => {
    await ctx.runMutation(components.authGoogle.provider._internal_dangerous_createAccount, {
      userId,
      providerAccountId,
    });
    return ctx.runMutation(components.auth.public._internal_dangerous_signIn, {
      claims: { method: "google", profile: {} },
      componentPath: "authGoogle",
      userId,
      accessTokenTtlSeconds: 3600,
      refreshInactivityTimeoutSeconds: 86400,
      sessionMaxLifetimeSeconds: 86400,
    });
  });
  return { userId, as: t.withIdentity(sessionIdentity(tokens)) };
}

const room = () => ({
  hostName: "ホスト",
  title: "決めること",
  theme: "",
  axes: ["軸"],
  tieMode: "roulette" as const,
  collectDeadline: Date.now() + DAY,
  voteHours: 24,
});

const TABLES = ["rooms", "members", "ideas", "marks", "votes", "feedback"] as const;
const counts = (t: T) =>
  t.run(async (ctx) => Promise.all(TABLES.map(async (n) => (await ctx.db.query(n).collect()).length)));

async function fill(t: T, code: string, token: string) {
  const guest = await t.mutation(api.rooms.join, { code, name: "参加者" });
  for (const s of [token, guest.token]) await t.mutation(api.rooms.saveIdea, { code, token: s, title: "案", body: "" });
  await t.run(async (ctx) => {
    const idea = (await ctx.db.query("ideas").order("desc").first())!;
    const base = { roomId: idea.roomId, round: 1 };
    await ctx.db.insert("marks", { ...base, ideaId: idea._id, axisId: "t0", mark: "o", reason: "" });
    await ctx.db.insert("votes", { ...base, memberId: idea.memberId!, approved: [idea._id] });
    await ctx.db.insert("feedback", { ...base, memberId: idea.memberId!, text: "意見" });
  });
  return guest.token;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("CONVEX_CLOUD_URL", "https://test.convex.cloud");
  vi.stubEnv("CONVEX_SITE_URL", "https://test.convex.site");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("会議の削除", () => {
  it("ホストだけが、ほかの会議に触れずに全データを消せる", async () => {
    const t = setup();
    const { as } = await signUp(t, "a");
    const kept = await as.mutation(api.rooms.create, room());
    await fill(t, kept.code, kept.token);
    const before = await counts(t);
    const target = await as.mutation(api.rooms.create, room());
    const guest = await fill(t, target.code, target.token);

    await expect(t.mutation(api.rooms.remove, { code: target.code, token: guest })).rejects.toThrow("ホストだけ");
    await t.mutation(api.rooms.remove, { code: target.code, token: target.token });
    expect(await counts(t)).toEqual(before);
  });

  it("消しても、1日に作れる数は戻らない", async () => {
    const t = setup();
    const { as } = await signUp(t, "a");
    for (let i = 0; i < 3; i++) {
      const { code, token } = await as.mutation(api.rooms.create, room());
      await as.mutation(api.rooms.remove, { code, token });
    }
    await expect(as.mutation(api.rooms.create, room())).rejects.toThrow("1日3つまで");
    vi.setSystemTime(Date.now() + DAY + 1000);
    expect(await as.query(api.rooms.myQuota, {})).toMatchObject({ used: 0 });
  });
});

describe("アカウントの削除", () => {
  it("自分の会議とログイン情報だけを消し、残ったセッションでは何もできない", async () => {
    const t = setup();
    const a = await signUp(t, "a");
    const b = await signUp(t, "b");
    const other = await b.as.mutation(api.rooms.create, room());
    await fill(t, other.code, other.token);
    const before = await counts(t);
    const mine = await a.as.mutation(api.rooms.create, room());
    await fill(t, mine.code, mine.token);

    await expect(t.mutation(api.users.deleteAccount, {})).rejects.toThrow("ログイン");
    await a.as.mutation(api.users.deleteAccount, {});
    await t.finishAllScheduledFunctions(() => vi.advanceTimersByTime(1));

    expect(await counts(t)).toEqual(before);
    expect(await t.run((ctx) => ctx.db.query("users").collect())).toMatchObject([{ _id: b.userId }]);
    expect(await a.as.query(api.users.me, {})).toBeNull();
    await expect(a.as.mutation(api.rooms.create, room())).rejects.toThrow("ログイン");
    expect(await b.as.query(api.users.me, {})).toMatchObject({ name: "b" });
  });
});

describe("お問い合わせ", () => {
  const form = { kind: "bug" as const, name: "", email: "a@example.com", message: "動かない", website: "" };
  const saved = (t: T) => t.run((ctx) => ctx.db.query("inquiries").collect());

  it("保存し、同じ宛先からの連投は止める", async () => {
    const t = setup();
    for (let i = 0; i < 3; i++) await t.mutation(api.contact.send, form);
    await expect(t.mutation(api.contact.send, { ...form, email: "A@example.com" })).rejects.toThrow("送信が続いている");
    await t.mutation(api.contact.send, { ...form, email: "b@example.com" });
    expect(await saved(t)).toHaveLength(4);
  });

  it("宛先を変えた大量の送信も止める", async () => {
    const t = setup();
    let ok = 0;
    for (let i = 0; i < 25; i++)
      await t.mutation(api.contact.send, { ...form, email: `u${i}@example.com` }).then(
        () => ok++,
        () => {},
      );
    expect(ok).toBe(20);
  });

  it("自動投稿は捨て、不正な入力は断る", async () => {
    const t = setup();
    await t.mutation(api.contact.send, { ...form, website: "x" });
    await expect(t.mutation(api.contact.send, { ...form, email: "abc" })).rejects.toThrow("形式");
    await expect(t.mutation(api.contact.send, { ...form, message: " " })).rejects.toThrow("入力してください");
    await expect(t.mutation(api.contact.send, { ...form, message: "あ".repeat(2001) })).rejects.toThrow("2000文字");
    expect(await saved(t)).toHaveLength(0);
  });

  it("中身と返信先を Discord に送り、メンションは無効にする", async () => {
    vi.stubEnv("CONTACT_DISCORD_WEBHOOK_URL", "https://discord.example/hook");
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    const t = setup();
    await t.mutation(api.contact.send, { ...form, name: "山田", message: "@everyone 動かない" });
    await t.finishAllScheduledFunctions(() => vi.advanceTimersByTime(1));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({
      embeds: [
        {
          title: "不具合の報告",
          description: "@everyone 動かない",
          fields: [{ value: "山田" }, { value: "a@example.com" }],
        },
      ],
      allowed_mentions: { parse: [] },
    });
    vi.unstubAllGlobals();
  });
});
