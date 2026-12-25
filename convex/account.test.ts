/// <reference types="vite/client" />
import { registerCore, sessionIdentity } from "@convex-dev/auth/test";
import { registerGoogleOauth } from "@convex-dev/auth/components/google/test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, components } from "./_generated/api";
import { jstDay, untilNextJstDay } from "../src/lib/time";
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

async function signIn(t: T, userId: string) {
  const tokens = await t.run((ctx) =>
    ctx.runMutation(components.auth.public._internal_dangerous_signIn, {
      claims: { method: "google", profile: {} },
      componentPath: "authGoogle",
      userId,
      accessTokenTtlSeconds: 3600,
      refreshInactivityTimeoutSeconds: 86400,
      sessionMaxLifetimeSeconds: 86400,
    }),
  );
  return t.withIdentity(sessionIdentity(tokens));
}

async function signUp(t: T, providerAccountId: string) {
  const userId = await t.run((ctx) => ctx.db.insert("users", { name: providerAccountId }));
  await t.run((ctx) =>
    ctx.runMutation(components.authGoogle.provider._internal_dangerous_createAccount, { userId, providerAccountId }),
  );
  return { userId, as: await signIn(t, userId) };
}

async function make(as: Pick<T, "mutation">) {
  const res = await as.mutation(api.rooms.create, room());
  if ("limited" in res) throw new Error(res.limited);
  return res;
}

async function join(t: T, code: string) {
  const res = await t.mutation(api.rooms.join, { code, name: "参加者" });
  if ("limited" in res) throw new Error(res.limited);
  return res;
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

const TABLES = ["rooms", "members", "ideas", "marks", "votes", "feedback", "hostKeys"] as const;
const counts = (t: T) =>
  t.run(async (ctx) => Promise.all(TABLES.map(async (n) => (await ctx.db.query(n).collect()).length)));

async function fill(t: T, code: string, token: string) {
  const guest = await join(t, code);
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
    const kept = await make(as);
    await fill(t, kept.code, kept.token);
    const before = await counts(t);
    const target = await make(as);
    const guest = await fill(t, target.code, target.token);

    await expect(t.mutation(api.rooms.remove, { code: target.code, token: guest })).rejects.toThrow("ホストだけ");
    await t.mutation(api.rooms.remove, { code: target.code, token: target.token });
    expect(await counts(t)).toEqual(before);
  });

  it("消しても1日に作れる数は戻らず、日本時間の0時に戻る", async () => {
    const t = setup();
    vi.setSystemTime(new Date("2030-01-01T22:00:00+09:00"));
    const { as } = await signUp(t, "a");
    for (let i = 0; i < 3; i++) {
      const { code, token } = await make(as);
      await as.mutation(api.rooms.remove, { code, token });
    }
    expect(await as.mutation(api.rooms.create, room())).toEqual({ limited: expect.stringContaining("1日3つまで") });
    vi.setSystemTime(new Date("2030-01-01T23:59:59+09:00"));
    expect(await as.query(api.rooms.myQuota, {})).toMatchObject({ used: 3 });
    vi.setSystemTime(new Date("2030-01-02T00:00:00+09:00"));
    expect(await as.query(api.rooms.myQuota, {})).toMatchObject({ used: 0 });
    await make(as);
    expect(await as.query(api.rooms.myQuota, {})).toMatchObject({ used: 1 });
  });
});

describe("マイページ", () => {
  const list = async (as: Pick<T, "query">) =>
    (await as.query(api.rooms.mine, { paginationOpts: { numItems: 30, cursor: null } })).page;

  it("自分が作った会議だけを、新しい順に出す", async () => {
    const t = setup();
    const a = await signUp(t, "a");
    const b = await signUp(t, "b");
    const first = await make(a.as);
    await make(b.as);
    vi.setSystemTime(Date.now() + 1000);
    const second = await make(a.as);
    expect((await list(a.as)).map((r) => r.code)).toEqual([second.code, first.code]);
    expect(await list(t)).toEqual([]);
  });

  it("作った本人は別の端末でもホストとして開け、元の端末の鍵も使い続けられる", async () => {
    const t = setup();
    const { as, userId } = await signUp(t, "a");
    const { code, token, memberId } = await make(as);
    const phone = await signIn(t, userId);
    expect(await phone.query(api.rooms.joinInfo, { code })).toMatchObject({ owned: true });
    const opened = await phone.mutation(api.rooms.openAsHost, { code });
    expect(opened.memberId).toBe(memberId);
    expect(opened.token).not.toBe(token);
    for (const k of [token, opened.token])
      expect((await t.query(api.rooms.view, { code, token: k })).me).toMatchObject({ id: memberId, isHost: true });
    expect(await phone.mutation(api.rooms.openAsHost, { code, token: opened.token })).toEqual(opened);
    expect(await phone.mutation(api.rooms.openAsHost, { code, token })).toMatchObject({ token });
    expect((await counts(t)).at(-1)).toBe(1);

    const guest = await join(t, code);
    expect((await phone.mutation(api.rooms.openAsHost, { code, token: guest.token })).token).not.toBe(guest.token);
    expect((await t.query(api.rooms.view, { code, token: guest.token })).me.isHost).toBe(false);
  });

  it("他人やログインしていない人は開けず、会議があるかどうかも分からない", async () => {
    const t = setup();
    const a = await signUp(t, "a");
    const b = await signUp(t, "b");
    const { code, token } = await make(a.as);
    const testRoom = await t.run((ctx) => ctx.db.query("rooms").first());
    for (const as of [t, b.as]) {
      expect(await as.query(api.rooms.joinInfo, { code })).toMatchObject({ owned: false });
      for (const args of [{ code }, { code, token }, { code: "ZZZZZZZZ" }])
        await expect(as.mutation(api.rooms.openAsHost, args)).rejects.toThrow("あなたが作った会議の中に見つかりません");
    }
    // 持ち主のいない会議（テスト用に作られたもの）も、誰も開けない
    await t.run((ctx) => ctx.db.patch(testRoom!._id, { ownerId: undefined }));
    for (const as of [t, a.as])
      await expect(as.mutation(api.rooms.openAsHost, { code })).rejects.toThrow("見つかりません");
  });

  it("鍵は1会議10個までで古いものから無効になり、会議を消すと残らない", async () => {
    const t = setup();
    const { as } = await signUp(t, "a");
    const { code, token } = await make(as);
    const tokens: string[] = [];
    for (let i = 0; i < 11; i++) {
      vi.setSystemTime(Date.now() + 1000);
      tokens.push((await as.mutation(api.rooms.openAsHost, { code })).token);
    }
    expect((await counts(t)).at(-1)).toBe(10);
    await expect(t.query(api.rooms.view, { code, token: tokens[0] })).rejects.toThrow("参加情報が見つかりません");
    await t.query(api.rooms.view, { code, token: tokens[1] });
    await t.query(api.rooms.view, { code, token });
    await t.mutation(api.rooms.remove, { code, token: tokens[10] });
    expect(await counts(t)).toEqual(TABLES.map(() => 0));
  });
});

describe("アカウントの削除", () => {
  it("自分の会議とログイン情報だけを消し、残ったセッションでは何もできない", async () => {
    const t = setup();
    const a = await signUp(t, "a");
    const b = await signUp(t, "b");
    const other = await make(b.as);
    await fill(t, other.code, other.token);
    const before = await counts(t);
    const mine = await make(a.as);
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

  it("Discord には種別だけを送り、個人情報や本文を含めない", async () => {
    vi.stubEnv("CONTACT_DISCORD_WEBHOOK_URL", "https://discord.example/hook");
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    const t = setup();
    await t.mutation(api.contact.send, { ...form, name: "山田" });
    await t.finishAllScheduledFunctions(() => vi.advanceTimersByTime(1));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = String(fetchMock.mock.calls[0][1]?.body);
    expect(body).toContain("不具合の報告");
    expect(body).not.toMatch(/example\.com|山田|動かない/);
    vi.unstubAllGlobals();
  });
});

describe("管理画面", () => {
  const sent: string[] = [];
  const lastCode = () => sent.at(-1)!.match(/\d{6}/)![0];

  beforeEach(() => {
    sent.length = 0;
    vi.stubEnv("ADMIN_EMAILS", "owner@example.com");
    vi.stubEnv("CONTACT_DISCORD_WEBHOOK_URL", "https://discord.example/contact");
    vi.stubEnv("ADMIN_CODE_DISCORD_WEBHOOK_URL", "https://discord.example/code");
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (url, init) => {
        sent.push(`${url} ${init?.body}`);
        return new Response(null, { status: 204 });
      }),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  async function login(t: T, id: string, email?: string) {
    const user = await signUp(t, id);
    await t.run((ctx) => ctx.db.patch(user.userId, { email }));
    return user;
  }
  async function code(t: T, as: Awaited<ReturnType<typeof signUp>>["as"]) {
    await as.mutation(api.admin.requestCode, {});
    await vi.advanceTimersByTimeAsync(10);
    await t.finishInProgressScheduledFunctions();
    return lastCode();
  }

  it("許可していない人は、状態も分からず、何も読めない", async () => {
    const t = setup();
    await t.mutation(api.contact.send, { kind: "bug", name: "", email: "a@example.com", message: "x", website: "" });
    const other = await login(t, "b", "other@example.com");
    const noEmail = await login(t, "c");
    for (const as of [t, other.as, noEmail.as]) {
      expect(await as.query(api.admin.status, {})).toBe("none");
      await expect(as.mutation(api.admin.requestCode, {})).rejects.toThrow("権限");
      await expect(as.query(api.admin.inquiries, { done: false })).rejects.toThrow("権限");
    }
  });

  it("確認コードは専用の送り先だけに送り、未設定なら通知用で代用せず断る", async () => {
    const t = setup();
    const { as } = await login(t, "a", "owner@example.com");
    await code(t, as);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatch(/^https:\/\/discord\.example\/code /);
    vi.stubEnv("ADMIN_CODE_DISCORD_WEBHOOK_URL", "");
    await expect(as.mutation(api.admin.requestCode, {})).rejects.toThrow("送り先が設定されていません");
    expect(sent).toHaveLength(1);
  });

  it("許可リストが空なら、誰も入れない", async () => {
    vi.stubEnv("ADMIN_EMAILS", "");
    const t = setup();
    const { as } = await login(t, "a", "owner@example.com");
    expect(await as.query(api.admin.status, {})).toBe("none");
  });

  it("確認コードを入れるまで読めず、12時間で切れる。別のログインには効かない", async () => {
    const t = setup();
    await t.mutation(api.contact.send, { kind: "bug", name: "", email: "a@example.com", message: "x", website: "" });
    const { as, userId } = await login(t, "a", "owner@example.com");
    expect(await as.query(api.admin.status, {})).toBe("needsCode");
    await expect(as.query(api.admin.inquiries, { done: false })).rejects.toThrow("権限");
    const c = await code(t, as);
    expect(await as.mutation(api.admin.verifyCode, { code: c })).toBe(true);
    const [row] = await as.query(api.admin.inquiries, { done: false });
    expect(row.message).toBe("x");

    const second = await signIn(t, userId);
    expect(await second.query(api.admin.status, {})).toBe("needsCode");
    expect(await second.mutation(api.admin.verifyCode, { code: c })).toBe(false);

    await as.mutation(api.admin.setDone, { id: row._id, done: true });
    expect(await as.query(api.admin.inquiries, { done: false })).toHaveLength(0);
    await as.mutation(api.admin.removeInquiry, { id: row._id });
    expect(await as.query(api.admin.inquiries, { done: true })).toHaveLength(0);

    vi.setSystemTime(Date.now() + DAY / 2 + 1000);
    await expect(as.query(api.admin.inquiries, { done: false })).rejects.toThrow("権限");
  });

  it("コードは5回間違えるか10分たつと無効になり、発行の回数にも限りがある", async () => {
    const t = setup();
    const { as } = await login(t, "a", "owner@example.com");
    const c = await code(t, as);
    const wrong = c === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++) expect(await as.mutation(api.admin.verifyCode, { code: wrong })).toBe(false);
    expect(await as.mutation(api.admin.verifyCode, { code: c })).toBe(false);

    // 発行の枠はランダムな時刻に切り替わるので、時計を進める前に回数を確かめる
    for (let i = 0; i < 3; i++) await code(t, as);
    const last = await code(t, as);
    await expect(as.mutation(api.admin.requestCode, {})).rejects.toThrow("続いて");
    vi.setSystemTime(Date.now() + 11 * 60_000);
    expect(await as.mutation(api.admin.verifyCode, { code: last })).toBe(false);
  });

  it("使われ方を数え、断った操作も記録し、会議を消しても数字は残る", async () => {
    const t = setup();
    const { as } = await login(t, "a", "owner@example.com");
    await as.mutation(api.admin.verifyCode, { code: await code(t, as) });
    const { code: c, token } = await make(as);
    const guest = await join(t, c);
    for (let i = 0; i < 5; i++) await t.mutation(api.rooms.saveIdea, { code: c, token, title: `案${i}`, body: "" });
    expect(await t.mutation(api.rooms.saveIdea, { code: c, token, title: "6つ目", body: "" })).toHaveProperty(
      "limited",
    );
    for (let i = 0; i < 10; i++) await join(t, c);
    expect(await t.mutation(api.rooms.join, { code: c, name: "13人目" })).toHaveProperty("limited");

    vi.stubEnv("AI_MOCK", "1");
    await t.mutation(api.rooms.host, { code: c, token, action: "close" });
    const { roomId, ideaIds } = await t.run(async (ctx) => {
      const r = (await ctx.db.query("rooms").first())!;
      const ideas = await ctx.db.query("ideas").collect();
      await ctx.db.patch(r._id, { phase: "judging", aiAttempts: 2 });
      return { roomId: r._id, ideaIds: ideas.map((i) => i._id) };
    });
    expect(await as.query(api.admin.overview, {})).toMatchObject({ stalledRooms: 1, openInquiries: 0 });
    await t.run(async (ctx) => {
      const host = (await ctx.db.query("members").collect()).find((m) => m.isHost)!;
      await ctx.db.patch(roomId, { phase: "voting", shortlist: [ideaIds[0]], participants: [host._id] });
    });
    await t.mutation(api.rooms.vote, { code: c, token, approved: [ideaIds[0]] });
    await t.mutation(api.rooms.remove, { code: c, token });

    const { totals, daily } = await as.query(api.admin.stats, { days: 7, today: jstDay() });
    expect(totals).toEqual({
      created: 1,
      closed: 1,
      closedMembers: 12,
      closedIdeas: 5,
      "decided:approval": 1,
      "limit:ideas": 1,
      "limit:members": 1,
    });
    expect(daily).toHaveLength(7);
    expect(daily.at(-1)).toMatchObject({ created: 1, decided: 1 });
    expect(guest.code).toBe(c);
    await expect(t.query(api.admin.stats, { days: 7, today: jstDay() })).rejects.toThrow("権限");
    await expect(t.query(api.admin.overview, {})).rejects.toThrow("権限");
  });

  it("日付は日本時間の0時で切り替わる", async () => {
    const t = setup();
    vi.setSystemTime(new Date("2030-01-01T23:59:59+09:00"));
    expect(untilNextJstDay()).toBe(1000);
    const { as } = await login(t, "a", "owner@example.com");
    await as.mutation(api.admin.verifyCode, { code: await code(t, as) });
    vi.setSystemTime(new Date("2030-01-01T23:59:59+09:00"));
    await make(as);
    vi.setSystemTime(new Date("2030-01-02T00:00:00+09:00"));
    await make(as);
    const { daily } = await as.query(api.admin.stats, { days: 7, today: jstDay() });
    expect(daily.slice(-2)).toMatchObject([
      { day: "2030-01-01", created: 1 },
      { day: "2030-01-02", created: 1 },
    ]);
  });
});
