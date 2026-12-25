import { HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { v } from "convex/values";
import { components, internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { env, internalAction, internalQuery, mutation } from "./_generated/server";
import { fail, sha256, text } from "./model";
import { inquiryKind } from "./schema";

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
    const id = await ctx.db.insert("inquiries", { kind: args.kind, name, email, message });
    await ctx.scheduler.runAfter(0, internal.contact.notify, { id });
  },
});

const KIND_LABEL: Record<Doc<"inquiries">["kind"], string> = {
  question: "使い方の質問",
  bug: "不具合の報告",
  request: "要望・感想",
  privacy: "個人情報について",
  business: "団体での利用・その他",
};

export const get = internalQuery({
  args: { id: v.id("inquiries") },
  handler: (ctx, { id }) => ctx.db.get(id),
});

export const notify = internalAction({
  args: { id: v.id("inquiries") },
  handler: async (ctx, { id }) => {
    const url = env.CONTACT_DISCORD_WEBHOOK_URL;
    if (!url) {
      console.warn("CONTACT_DISCORD_WEBHOOK_URL が未設定のため、お問い合わせの通知を送っていません");
      return;
    }
    const inquiry = await ctx.runQuery(internal.contact.get, { id });
    if (!inquiry) return;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content: "Temora にお問い合わせが届きました",
        embeds: [
          {
            title: KIND_LABEL[inquiry.kind],
            description: inquiry.message,
            fields: [
              { name: "お名前", value: inquiry.name ?? "（未記入）" },
              { name: "返信先", value: inquiry.email },
            ],
            timestamp: new Date(inquiry._creationTime).toISOString(),
          },
        ],
        // 本文に @everyone などと書かれても、通知が飛ばないようにする
        allowed_mentions: { parse: [] },
      }),
    });
    if (!res.ok) throw new Error(`通知に失敗しました: ${res.status}`);
  },
});
