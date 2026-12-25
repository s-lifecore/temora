import { jstDay } from "../src/lib/time";
import type { MutationCtx } from "./_generated/server";

export type AiKind = "assist" | "judge" | "revise";

export type StatKey =
  | "created"
  | "closed"
  | "closedMembers"
  | "closedIdeas"
  | "revised"
  | `decided:${"approval" | "most" | "roulette" | "manual"}`
  | `limit:${"rooms" | "members" | "ideas" | "assistMember" | "assistRoom" | "judge" | "aiDaily"}`
  | `ai:${"input" | "output" | "nano"}:${AiKind}`
  | "ai:unpriced";

export async function bump(ctx: MutationCtx, key: StatKey, by = 1) {
  const day = jstDay();
  const row = await ctx.db
    .query("dailyStats")
    .withIndex("by_day_key", (q) => q.eq("day", day).eq("key", key))
    .unique();
  if (row) await ctx.db.patch(row._id, { count: row.count + by });
  else await ctx.db.insert("dailyStats", { day, key, count: by });
}
