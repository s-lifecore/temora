import type { MutationCtx } from "./_generated/server";

export type StatKey =
  | "created"
  | "closed"
  | "closedMembers"
  | "closedIdeas"
  | "revised"
  | `decided:${"approval" | "most" | "roulette" | "manual"}`
  | `limit:${"rooms" | "members" | "ideas" | "assistMember" | "assistRoom" | "judge" | "aiDaily"}`;

const DAY = 86_400_000;

export const jstDay = (t = Date.now()) => new Date(t + 9 * 3_600_000).toISOString().slice(0, 10);

export const lastDays = (n: number, now = Date.now()) =>
  Array.from({ length: n }, (_, i) => jstDay(now - (n - 1 - i) * DAY));

export async function bump(ctx: MutationCtx, key: StatKey, by = 1) {
  const day = jstDay();
  const row = await ctx.db
    .query("dailyStats")
    .withIndex("by_day_key", (q) => q.eq("day", day).eq("key", key))
    .unique();
  if (row) await ctx.db.patch(row._id, { count: row.count + by });
  else await ctx.db.insert("dailyStats", { day, key, count: by });
}
