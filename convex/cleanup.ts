import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import { deleteRoom, roomExpiry } from "./model";
import { INQUIRY_KEEP_DAYS, expiryFrom } from "../src/lib/retention";

const BATCH = 500;

export const daily = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();

    // 期限を持たない古いデータは、すぐには消さず、今日から数え始める
    const undated = await ctx.db
      .query("rooms")
      .withIndex("by_expiry", (q) => q.eq("expiresAt", undefined))
      .take(BATCH);
    for (const room of undated)
      await ctx.db.patch(room._id, {
        expiresAt: roomExpiry(room, Math.max(now, room.collectDeadline, room.phaseDeadline ?? 0)),
      });
    const undatedInquiries = await ctx.db
      .query("inquiries")
      .withIndex("by_done_expiry", (q) => q.eq("done", true).eq("expiresAt", undefined))
      .take(BATCH);
    for (const i of undatedInquiries) await ctx.db.patch(i._id, { expiresAt: expiryFrom(now, INQUIRY_KEEP_DAYS) });

    // 値のない行は索引でいちばん小さい扱いになるので、gt(0) で必ず外す
    const inquiries = await ctx.db
      .query("inquiries")
      .withIndex("by_done_expiry", (q) => q.eq("done", true).gt("expiresAt", 0).lte("expiresAt", now))
      .take(BATCH);
    for (const i of inquiries) await ctx.db.delete(i._id);

    // 1件の失敗でほかが止まらないように、会議は1つずつ別の処理で消す
    const rooms = await ctx.db
      .query("rooms")
      .withIndex("by_expiry", (q) => q.gt("expiresAt", 0).lte("expiresAt", now))
      .take(BATCH);
    for (const room of rooms) await ctx.scheduler.runAfter(0, internal.cleanup.expireRoom, { roomId: room._id });
  },
});

export const expireRoom = internalMutation({
  args: { roomId: v.id("rooms") },
  handler: async (ctx, { roomId }) => {
    const room = await ctx.db.get(roomId);
    // 予約してから消すまでの間に会議が進み、期限が延びていることがある
    if (room?.expiresAt && room.expiresAt <= Date.now()) await deleteRoom(ctx, room);
  },
});
