import { getAuthUserId } from "@convex-dev/auth/server";
import { HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { v } from "convex/values";
import { components, internal } from "./_generated/api";
import { env, internalAction, internalMutation, mutation, query, type QueryCtx } from "./_generated/server";
import { postToDiscord } from "./discord";
import { AUTO_AI_ATTEMPTS, aiDailyLimit, fail, sha256 } from "./model";
import type { StatKey } from "./stats";
import { daysUntil } from "../src/lib/time";
import { INQUIRY_KEEP_DAYS, expiryFrom } from "../src/lib/retention";

const CODE_TTL = 10 * MINUTE;
const ADMIN_TTL = 12 * HOUR;
const MAX_ATTEMPTS = 5;

const limiter = new RateLimiter(components.rateLimiter, {
  adminCode: { kind: "fixed window", rate: 5, period: HOUR },
});

const adminEmails = () =>
  (env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

// 一段階目：許可した Google アカウントでログインしているか。users.email には Google が確認済みのものだけが入る
async function candidate(ctx: QueryCtx) {
  const userId = await getAuthUserId(ctx);
  const identity = userId && (await ctx.auth.getUserIdentity());
  if (!identity) return null;
  const email = (await ctx.db.get(userId))?.email?.toLowerCase();
  if (!email || !adminEmails().includes(email)) return null;
  const sessionId = identity.subject;
  const row = await ctx.db
    .query("adminSessions")
    .withIndex("by_session", (q) => q.eq("sessionId", sessionId))
    .unique();
  return { userId, sessionId, row };
}

const verified = (c: Awaited<ReturnType<typeof candidate>>) => (c?.row?.verifiedUntil ?? 0) > Date.now();

async function requireAdmin(ctx: QueryCtx) {
  if (!verified(await candidate(ctx))) fail("権限がありません");
}

const hashCode = (sessionId: string, code: string) => sha256(`${sessionId}:${code}`);

export const status = query({
  args: {},
  handler: async (ctx) => {
    const c = await candidate(ctx);
    if (!c) return "none" as const;
    return verified(c) ? ("ok" as const) : ("needsCode" as const);
  },
});

export const requestCode = mutation({
  args: {},
  handler: async (ctx) => {
    const c = await candidate(ctx);
    if (!c) fail("権限がありません");
    // 通知用の Webhook では代用しない。通知のチャンネルを見られる人に、コードまで見えてしまうため
    if (!env.ADMIN_CODE_DISCORD_WEBHOOK_URL) fail("確認コードの送り先が設定されていません");
    if (!(await limiter.limit(ctx, "adminCode", { key: c.userId })).ok)
      fail("コードの発行が続いています。1時間ほどおいてから試してください");
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0");
    const fields = {
      codeHash: await hashCode(c.sessionId, code),
      codeExpiresAt: Date.now() + CODE_TTL,
      attempts: 0,
    };
    if (c.row) await ctx.db.patch(c.row._id, fields);
    else await ctx.db.insert("adminSessions", { sessionId: c.sessionId, ...fields });
    await ctx.scheduler.runAfter(0, internal.admin.sendCode, { code });
  },
});

export const sendCode = internalAction({
  args: { code: v.string() },
  handler: async (_ctx, { code }) => {
    await postToDiscord(
      env.ADMIN_CODE_DISCORD_WEBHOOK_URL,
      `Temora 管理画面の確認コード：${code}（10分間有効）\nログインした覚えがなければ、Google アカウントを確認してください`,
    );
  },
});

// 例外にすると失敗回数の記録まで巻き戻るので、結果は戻り値で返す
export const verifyCode = mutation({
  args: { code: v.string() },
  returns: v.boolean(),
  handler: async (ctx, { code }) => {
    const row = (await candidate(ctx))?.row;
    if (!row?.codeHash || row.codeExpiresAt <= Date.now() || row.attempts >= MAX_ATTEMPTS) return false;
    if ((await hashCode(row.sessionId, code.trim())) !== row.codeHash) {
      await ctx.db.patch(row._id, { attempts: row.attempts + 1 });
      return false;
    }
    const verifiedUntil = Date.now() + ADMIN_TTL;
    await ctx.db.patch(row._id, { codeHash: undefined, verifiedUntil });
    // 開いたままの画面も期限で閉じるように、記録そのものを消す
    await ctx.scheduler.runAt(verifiedUntil, internal.admin.expire, { id: row._id, verifiedUntil });
    return true;
  },
});

export const expire = internalMutation({
  args: { id: v.id("adminSessions"), verifiedUntil: v.number() },
  handler: async (ctx, { id, verifiedUntil }) => {
    if ((await ctx.db.get(id))?.verifiedUntil === verifiedUntil) await ctx.db.delete(id);
  },
});

export const inquiries = query({
  args: { done: v.boolean() },
  handler: async (ctx, { done }) => {
    await requireAdmin(ctx);
    return await ctx.db
      .query("inquiries")
      .withIndex("by_done", (q) => q.eq("done", done))
      .order("desc")
      .take(100);
  },
});

export const overview = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const open = await ctx.db
      .query("inquiries")
      .withIndex("by_done", (q) => q.eq("done", false))
      .take(100);
    const stalled = await Promise.all(
      (["judging", "revising"] as const).map((phase) =>
        ctx.db
          .query("rooms")
          .withIndex("by_phase", (q) => q.eq("phase", phase).gte("aiAttempts", AUTO_AI_ATTEMPTS))
          .take(100),
      ),
    );
    return { openInquiries: open.length, stalledRooms: stalled.flat().length, aiLimit: aiDailyLimit() };
  },
});

export const stats = query({
  // today は画面から渡す。時刻が進んだだけでは、購読中のクエリは再実行されないため
  args: { days: v.union(v.literal(7), v.literal(30), v.literal(90)), today: v.string() },
  handler: async (ctx, { days, today }) => {
    await requireAdmin(ctx);
    const range = daysUntil(today, days);
    const rows = await ctx.db
      .query("dailyStats")
      .withIndex("by_day_key", (q) => q.gte("day", range[0]))
      .collect();
    const ai = await ctx.db
      .query("aiUsage")
      .withIndex("by_day", (q) => q.gte("day", range[0]))
      .collect();
    const totals: Partial<Record<StatKey, number>> = {};
    const daily = new Map(range.map((day) => [day, { day, created: 0, decided: 0, ai: 0, input: 0, output: 0 }]));
    for (const { day, key, count } of rows) {
      totals[key as StatKey] = (totals[key as StatKey] ?? 0) + count;
      const d = daily.get(day);
      if (d && key === "created") d.created += count;
      if (d && key.startsWith("decided:")) d.decided += count;
      if (d && key.startsWith("ai:input:")) d.input += count;
      if (d && key.startsWith("ai:output:")) d.output += count;
    }
    for (const { day, count } of ai) {
      const d = daily.get(day);
      if (d) d.ai = count;
    }
    return { totals, daily: [...daily.values()] };
  },
});

export const setDone = mutation({
  args: { id: v.id("inquiries"), done: v.boolean() },
  handler: async (ctx, { id, done }) => {
    await requireAdmin(ctx);
    const inquiry = await ctx.db.get(id);
    if (!inquiry || inquiry.done === done) return;
    await ctx.db.patch(id, { done, expiresAt: done ? expiryFrom(Date.now(), INQUIRY_KEEP_DAYS) : undefined });
  },
});

export const removeInquiry = mutation({
  args: { id: v.id("inquiries") },
  handler: async (ctx, { id }) => {
    await requireAdmin(ctx);
    await ctx.db.delete(id);
  },
});
