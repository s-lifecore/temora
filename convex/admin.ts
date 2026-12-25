import { getAuthUserId } from "@convex-dev/auth/server";
import { HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { v } from "convex/values";
import { components, internal } from "./_generated/api";
import { env, internalAction, internalMutation, mutation, query, type QueryCtx } from "./_generated/server";
import { postToDiscord } from "./discord";
import { aiDailyLimit, aiUsedToday, fail, sha256 } from "./model";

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

export const usage = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return { used: await aiUsedToday(ctx), limit: aiDailyLimit() };
  },
});

export const setDone = mutation({
  args: { id: v.id("inquiries"), done: v.boolean() },
  handler: async (ctx, { id, done }) => {
    await requireAdmin(ctx);
    await ctx.db.patch(id, { done });
  },
});

export const removeInquiry = mutation({
  args: { id: v.id("inquiries") },
  handler: async (ctx, { id }) => {
    await requireAdmin(ctx);
    await ctx.db.delete(id);
  },
});
