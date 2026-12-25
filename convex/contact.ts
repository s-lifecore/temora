import { HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { v } from "convex/values";
import { components, internal } from "./_generated/api";
import { env, internalAction, mutation } from "./_generated/server";
import { ADMIN_URL, postToDiscord } from "./discord";
import { fail, sha256, text } from "./model";
import { inquiryKind } from "./schema";
import { INQUIRY_KINDS } from "../src/lib/inquiry";

const limiter = new RateLimiter(components.rateLimiter, {
  contactByEmail: { kind: "fixed window", rate: 3, period: HOUR },
  contactAll: { kind: "token bucket", rate: 20, period: HOUR, capacity: 20 },
});

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const send = mutation({
  args: { kind: inquiryKind, name: v.string(), email: v.string(), message: v.string(), website: v.string() },
  handler: async (ctx, args) => {
    // website は人には見えない入力欄。埋まっていたら自動投稿とみなし、成功したふりをして捨てる
    if (args.website) return;
    const email = text(args.email, "メールアドレス", 254, 1);
    if (!EMAIL.test(email)) fail("メールアドレスの形式が正しくありません");
    const message = text(args.message, "お問い合わせ内容", 2000, 1);
    const name = text(args.name, "お名前", 50) || undefined;

    const perEmail = await limiter.limit(ctx, "contactByEmail", { key: await sha256(email.toLowerCase()) });
    const all = perEmail.ok ? await limiter.limit(ctx, "contactAll") : perEmail;
    if (!all.ok) {
      const minutes = Math.ceil((all.retryAfter ?? HOUR) / MINUTE);
      fail(`送信が続いているため、受け付けられませんでした。${minutes}分ほどおいてから送ってください`);
    }
    await ctx.db.insert("inquiries", { kind: args.kind, name, email, message, done: false });
    await ctx.scheduler.runAfter(0, internal.contact.notify, { kind: args.kind });
  },
});

// 個人情報を外部に渡さないように、届いたことと種別だけを知らせる。中身は管理画面で読む
export const notify = internalAction({
  args: { kind: inquiryKind },
  handler: async (_ctx, { kind }) => {
    await postToDiscord(
      env.CONTACT_DISCORD_WEBHOOK_URL,
      `Temora にお問い合わせが届きました（${INQUIRY_KINDS[kind]}）\n${ADMIN_URL}`,
    );
  },
});
