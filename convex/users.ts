import { getAuthUserId } from "@convex-dev/auth/server";
import { vGoogleProfile } from "@convex-dev/auth/methods/google/server";
import { v } from "convex/values";
import { components, internal } from "./_generated/api";
import { internalMutation, mutation, query } from "./_generated/server";
import { deleteRoom, fail } from "./model";

export const createUserGoogle = internalMutation({
  args: { method: v.object({ name: v.literal("google"), profile: vGoogleProfile }) },
  returns: v.id("users"),
  handler: async (ctx, { method }) => {
    const { profile } = method;
    return await ctx.db.insert("users", {
      name: profile.name,
      email: profile.emailVerified ? profile.email : undefined,
      image: profile.picture,
    });
  },
});

export const me = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const user = await ctx.db.get(userId);
    return user ? { name: user.name ?? null, image: user.image ?? null } : null;
  },
});

export const deleteAccount = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) fail("ログインしてください");
    const rooms = await ctx.db
      .query("rooms")
      .withIndex("by_owner", (q) => q.eq("ownerId", userId))
      .collect();
    // 1回の処理で書き込める量に限りがあるので、会議ごとに分けて消す
    for (const room of rooms) await ctx.scheduler.runAfter(0, internal.users.deleteOwnedRoom, { roomId: room._id });
    if (await ctx.db.get(userId)) await ctx.db.delete(userId);
    await ctx.runMutation(components.authGoogle.provider.deleteUser, { userId });
    const sessions = await ctx.runQuery(components.auth.public.listSessions, { userId });
    await ctx.runMutation(components.auth.public.revokeSessions, { sessionIds: sessions.map((s) => s.sessionId) });
  },
});

export const deleteOwnedRoom = internalMutation({
  args: { roomId: v.id("rooms") },
  handler: async (ctx, { roomId }) => {
    const room = await ctx.db.get(roomId);
    if (room) await deleteRoom(ctx, room);
  },
});
