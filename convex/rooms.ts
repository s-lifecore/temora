import { paginationOptsValidator } from "convex/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { v, type ObjectType } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server";
import {
  AI_LIMIT_MESSAGE,
  AUTO_AI_ATTEMPTS,
  MANUAL_MODEL,
  HOUR,
  auth,
  axesOf,
  closeFeedback,
  closeVoting,
  deleteRoom,
  decideWithoutRevision,
  fail,
  hostOf,
  ideasOf,
  maybeCloseCollecting,
  maybeCloseFeedback,
  maybeCloseVoting,
  membersOf,
  randomCode,
  openVoting,
  randomToken,
  requirePhase,
  roomsCreatedToday,
  roomByCode,
  roomExpiry,
  scheduleAi,
  scheduleCollectDeadline,
  sha256,
  startJudging,
  text,
} from "./model";
import { bump } from "./stats";
import { DEFAULT_PLAN, planOf, type PlanId } from "../src/lib/plans";
import { jstDayStart } from "../src/lib/time";
import { MAX_MUST_HAVES, tally, threshold } from "../src/lib/rules";
import { design } from "./schema";

const session = { code: v.string(), token: v.string() };

const createArgs = {
  hostName: v.string(),
  title: v.string(),
  theme: v.string(),
  axes: v.array(v.string()),
  tieMode: v.union(v.literal("manual"), v.literal("roulette")),
  design: v.optional(design),
  collectDeadline: v.number(),
  voteHours: v.number(),
};

// 例外にすると「上限に当たった」記録まで巻き戻るので、上限だけは戻り値で返す（画面側は unwrap で例外に直す）
const limited = (message: string) => ({ limited: message });

async function createRoom(
  ctx: MutationCtx,
  args: ObjectType<typeof createArgs>,
  owner: { id?: Id<"users">; plan: PlanId },
) {
  const axes = args.axes.map((a) => a.trim()).filter(Boolean);
  if (axes.length > 6) fail("判断軸は6つまでです");
  axes.forEach((a) => text(a, "判断軸", 40, 1));
  const now = Date.now();
  if (!Number.isFinite(args.collectDeadline) || args.collectDeadline < now + 10 * 60_000)
    fail("案の締切は、今から10分以上あとの日時にしてください");
  if (args.collectDeadline > now + 14 * 24 * HOUR) fail("案の締切は、2週間以内の日時にしてください");
  if (args.voteHours < 1 || args.voteHours > 168) fail("承認を受け付ける時間の指定が正しくありません");

  let code = randomCode();
  for (let i = 0; i < 5; i++) {
    const dup = await ctx.db
      .query("rooms")
      .withIndex("by_code", (q) => q.eq("code", code))
      .unique();
    if (!dup) break;
    code = randomCode();
  }
  const roomId = await ctx.db.insert("rooms", {
    ownerId: owner.id,
    plan: owner.plan,
    code,
    title: text(args.title, "決めること", 60, 1),
    theme: text(args.theme, "お題", 400),
    axes,
    tieMode: args.tieMode,
    design: args.design ?? "simple",
    collectDeadline: args.collectDeadline,
    expiresAt: roomExpiry({ plan: owner.plan }, args.collectDeadline),
    voteHours: args.voteHours,
    phase: "collecting",
    round: 1,
    participants: [],
    shortlist: [],
    excluded: [],
    tieIds: [],
    aiAttempts: 0,
  });
  const token = randomToken();
  const memberId = await ctx.db.insert("members", {
    roomId,
    name: text(args.hostName, "名前", 30, 1),
    tokenHash: await sha256(token),
    isHost: true,
    mustHaves: [],
    ready: false,
    assistCount: 0,
  });
  await scheduleCollectDeadline(ctx, (await ctx.db.get(roomId))!);
  return { code, memberId, token };
}

export const create = mutation({
  args: createArgs,
  handler: async (ctx, args) => {
    const ownerId = await getAuthUserId(ctx);
    if (!ownerId) fail("会議を作るにはログインしてください");
    const owner = await ctx.db.get(ownerId);
    if (!owner) fail("会議を作るにはログインしてください");
    const planId = owner.plan ?? DEFAULT_PLAN;
    const plan = planOf(planId);
    if ((await roomsCreatedToday(ctx, ownerId)) >= plan.roomsPerDay) {
      await bump(ctx, "limit:rooms");
      return limited(`会議を作れるのは1日${plan.roomsPerDay}つまでです。日付が変わる0時（日本時間）から、また作れます`);
    }
    await bump(ctx, "created");
    return createRoom(ctx, args, { id: ownerId, plan: planId });
  },
});

export const createForTest = internalMutation({
  args: createArgs,
  handler: (ctx, args) => createRoom(ctx, args, { plan: DEFAULT_PLAN }),
});

export const myQuota = query({
  // today は、0時をまたいで開いたままの画面で数え直すためだけのもの。上限の判定には使わない
  args: { today: v.optional(v.string()) },
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const user = await ctx.db.get(userId);
    const plan = planOf(user?.plan);
    return { used: await roomsCreatedToday(ctx, userId), limit: plan.roomsPerDay };
  },
});

export const mine = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return { page: [], isDone: true, continueCursor: "" };
    const res = await ctx.db
      .query("rooms")
      .withIndex("by_owner", (q) => q.eq("ownerId", userId))
      .order("desc")
      .paginate(paginationOpts);
    const page = await Promise.all(
      res.page.map(async (room) => ({
        code: room.code,
        title: room.title,
        phase: room.phase,
        createdAt: room._creationTime,
        expiresAt: room.expiresAt ?? null,
        deadline: room.phase === "collecting" ? room.collectDeadline : (room.phaseDeadline ?? null),
        decided: room.decidedIdeaId ? ((await ctx.db.get(room.decidedIdeaId))?.title ?? null) : null,
        waitingForHost: room.phase === "tie" || aiStopped(room),
      })),
    );
    return { ...res, page };
  },
});

const MAX_HOST_KEYS = 10;

export const openAsHost = mutation({
  args: { code: v.string(), token: v.optional(v.string()) },
  handler: async (ctx, { code, token }) => {
    const userId = await getAuthUserId(ctx);
    const room = await ctx.db
      .query("rooms")
      .withIndex("by_code", (q) => q.eq("code", code))
      .unique();
    // 他人の会議があるかどうかを、文言の違いで知らせない
    if (!userId || !room || room.ownerId !== userId) fail("あなたが作った会議の中に見つかりません");
    const host = await hostOf(ctx, room._id);
    if (!host) fail("あなたが作った会議の中に見つかりません");

    const keys = await ctx.db
      .query("hostKeys")
      .withIndex("by_room_token", (q) => q.eq("roomId", room._id))
      .collect();
    if (token) {
      const hash = await sha256(token);
      if (host.tokenHash === hash || keys.some((k) => k.tokenHash === hash)) return { code, memberId: host._id, token };
    }
    const oldest = keys.sort((a, b) => a._creationTime - b._creationTime);
    for (const key of oldest.slice(0, Math.max(0, keys.length - MAX_HOST_KEYS + 1))) await ctx.db.delete(key._id);
    const fresh = randomToken();
    await ctx.db.insert("hostKeys", { roomId: room._id, tokenHash: await sha256(fresh) });
    return { code, memberId: host._id, token: fresh };
  },
});

export const joinInfo = query({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const room = await ctx.db
      .query("rooms")
      .withIndex("by_code", (q) => q.eq("code", code.toUpperCase()))
      .unique();
    if (!room) return null;
    const userId = await getAuthUserId(ctx);
    return {
      title: room.title,
      theme: room.theme,
      design: room.design ?? "simple",
      open: room.phase === "collecting",
      owned: !!userId && room.ownerId === userId,
    };
  },
});

export const join = mutation({
  args: { code: v.string(), name: v.string() },
  handler: async (ctx, { code, name }) => {
    const room = await roomByCode(ctx, code);
    if (room.phase !== "collecting") fail("案の受付が終わったので、新しく参加できません");
    const { maxMembers } = planOf(room.plan);
    if ((await membersOf(ctx, room._id)).length >= maxMembers) {
      await bump(ctx, "limit:members");
      return limited(`この会議に参加できるのは${maxMembers}人までです`);
    }
    const token = randomToken();
    const memberId = await ctx.db.insert("members", {
      roomId: room._id,
      name: text(name, "名前", 30, 1),
      tokenHash: await sha256(token),
      isHost: false,
      mustHaves: [],
      ready: false,
      assistCount: 0,
    });
    return { code: room.code, memberId, token };
  },
});

export const saveIdea = mutation({
  args: { ...session, id: v.optional(v.id("ideas")), title: v.string(), body: v.string() },
  handler: async (ctx, { code, token, id, title, body }): Promise<{ limited: string } | null> => {
    const { room, me } = await auth(ctx, code, token);
    requirePhase(room, "collecting");
    const fields = { title: text(title, "案の名前", 40, 1), body: text(body, "案の説明", 1200) };
    if (id) {
      const idea = await ctx.db.get(id);
      if (!idea || idea.memberId !== me._id) fail("案が見つかりません");
      await ctx.db.patch(id, fields);
      return null;
    }
    const mine = (await ideasOf(ctx, room._id)).filter((i) => i.memberId === me._id);
    const { maxIdeasPerMember } = planOf(room.plan);
    if (mine.length >= maxIdeasPerMember) {
      await bump(ctx, "limit:ideas");
      return limited(`案は1人${maxIdeasPerMember}つまでです`);
    }
    await ctx.db.insert("ideas", { roomId: room._id, memberId: me._id, round: 1, ...fields });
    return null;
  },
});

export const deleteIdea = mutation({
  args: { ...session, id: v.id("ideas") },
  handler: async (ctx, { code, token, id }) => {
    const { room, me } = await auth(ctx, code, token);
    requirePhase(room, "collecting");
    const idea = await ctx.db.get(id);
    if (!idea || idea.memberId !== me._id) fail("案が見つかりません");
    await ctx.db.delete(id);
  },
});

export const updateMe = mutation({
  args: { ...session, mustHaves: v.optional(v.array(v.string())), ready: v.optional(v.boolean()) },
  handler: async (ctx, { code, token, mustHaves, ready }) => {
    const { room, me } = await auth(ctx, code, token);
    requirePhase(room, "collecting");
    const patch: Partial<Doc<"members">> = {};
    if (mustHaves) {
      const list = mustHaves.map((m) => m.trim()).filter(Boolean);
      if (list.length > MAX_MUST_HAVES) fail(`譲れない条件は${MAX_MUST_HAVES}つまでです`);
      patch.mustHaves = list.map((m) => text(m, "譲れない条件", 40, 1));
    }
    if (ready !== undefined) patch.ready = ready;
    await ctx.db.patch(me._id, patch);
    await maybeCloseCollecting(ctx, room);
  },
});

export const vote = mutation({
  args: { ...session, approved: v.array(v.id("ideas")) },
  handler: async (ctx, { code, token, approved }) => {
    const { room, me } = await auth(ctx, code, token);
    requirePhase(room, "voting");
    if (!room.participants.includes(me._id)) fail("この会議の参加者だけが承認できます");
    const valid = [...new Set(approved)].filter((id) => room.shortlist.includes(id));
    const existing = await ctx.db
      .query("votes")
      .withIndex("by_room_round", (q) => q.eq("roomId", room._id).eq("round", room.round).eq("memberId", me._id))
      .unique();
    if (existing) await ctx.db.patch(existing._id, { approved: valid });
    else await ctx.db.insert("votes", { roomId: room._id, round: room.round, memberId: me._id, approved: valid });
    await maybeCloseVoting(ctx, room);
  },
});

export const sendFeedback = mutation({
  args: { ...session, text: v.string() },
  handler: async (ctx, args) => {
    const { room, me } = await auth(ctx, args.code, args.token);
    requirePhase(room, "feedback");
    if (!room.participants.includes(me._id)) fail("この会議の参加者だけが送れます");
    const body = text(args.text, "意見", 400);
    const existing = await ctx.db
      .query("feedback")
      .withIndex("by_room_round", (q) => q.eq("roomId", room._id).eq("round", room.round).eq("memberId", me._id))
      .unique();
    if (existing) await ctx.db.patch(existing._id, { text: body });
    else await ctx.db.insert("feedback", { roomId: room._id, round: room.round, memberId: me._id, text: body });
    await maybeCloseFeedback(ctx, room);
  },
});

const stalled = (room: Doc<"rooms">) => room.aiAttempts >= AUTO_AI_ATTEMPTS;
const aiStopped = (room: Doc<"rooms">) => (room.phase === "judging" || room.phase === "revising") && stalled(room);

export const host = mutation({
  args: {
    ...session,
    action: v.union(v.literal("close"), v.literal("retry"), v.literal("pick")),
    ideaId: v.optional(v.id("ideas")),
  },
  handler: async (ctx, { code, token, action, ideaId }) => {
    const { room, me } = await auth(ctx, code, token);
    if (!me.isHost) fail("ホストだけができる操作です");

    if (action === "close") {
      if (room.phase === "collecting") {
        if (!(await startJudging(ctx, room))) fail("案が1つもないので締め切れません");
      } else if (room.phase === "voting") await closeVoting(ctx, room);
      else if (room.phase === "feedback") await closeFeedback(ctx, room);
      else fail("いまは締め切れません");
    }

    if (action === "retry") {
      if (room.phase !== "judging" && room.phase !== "revising") fail("やり直す処理がありません");
      if (!stalled(room)) fail("AI の処理が止まっているときだけ、やり直せます");
      await ctx.db.patch(room._id, { aiAttempts: 0, aiError: undefined });
      await scheduleAi(ctx, room._id, room.phase, room.round);
    }

    if (action === "pick") {
      if (room.phase !== "tie" || !ideaId || !room.tieIds.includes(ideaId)) fail("同数の案の中から選んでください");
      await bump(ctx, "decided:manual");
      await ctx.db.patch(room._id, {
        phase: "decided",
        decidedIdeaId: ideaId,
        decidedBy: "manual",
        expiresAt: roomExpiry(room),
      });
    }
  },
});

export const remove = mutation({
  args: session,
  handler: async (ctx, { code, token }) => {
    const { room, me } = await auth(ctx, code, token);
    if (!me.isHost) fail("ホストだけができる操作です");
    const owner = room.ownerId && (await ctx.db.get(room.ownerId));
    if (owner) {
      const since = jstDayStart();
      const times = [...(owner.deletedRoomTimes ?? []), room._creationTime].filter((t) => t >= since);
      await ctx.db.patch(owner._id, { deletedRoomTimes: times });
    }
    await deleteRoom(ctx, room);
  },
});

export const manualJudge = mutation({
  args: {
    ...session,
    marks: v.array(
      v.object({
        ideaId: v.id("ideas"),
        axisId: v.string(),
        mark: v.union(v.literal("o"), v.literal("d"), v.literal("x")),
      }),
    ),
  },
  handler: async (ctx, { code, token, marks }) => {
    const { room, me } = await auth(ctx, code, token);
    if (!me.isHost) fail("ホストだけができる操作です");
    requirePhase(room, "judging");
    if (!stalled(room)) fail("AI の判定が止まっているときだけ、手動で判定できます");
    const ideas = (await ideasOf(ctx, room._id)).filter((i) => i.round === room.round);
    const axes = await axesOf(ctx, room);
    const given = new Map(marks.map((m) => [`${m.ideaId}:${m.axisId}`, m.mark]));
    const judged = [];
    for (const idea of ideas) {
      const row: Record<string, "o" | "d" | "x"> = {};
      for (const axis of axes) {
        const mark = given.get(`${idea._id}:${axis.id}`) ?? "d";
        row[axis.id] = mark;
        await ctx.db.insert("marks", {
          roomId: room._id,
          round: room.round,
          ideaId: idea._id,
          axisId: axis.id,
          mark,
          reason: "ホストが手動で判定",
        });
      }
      judged.push({ ideaId: idea._id, marks: row });
    }
    await ctx.db.patch(room._id, { modelUsed: MANUAL_MODEL });
    await openVoting(ctx, room, judged);
  },
});

export const skipRevision = mutation({
  args: session,
  handler: async (ctx, { code, token }) => {
    const { room, me } = await auth(ctx, code, token);
    if (!me.isHost) fail("ホストだけができる操作です");
    requirePhase(room, "revising");
    if (!stalled(room)) fail("AI の改訂が止まっているときだけ使えます");
    await decideWithoutRevision(ctx, room);
  },
});

export const view = query({
  args: session,
  handler: async (ctx, { code, token }) => {
    const { room, me } = await auth(ctx, code, token);
    const [ms, list] = await Promise.all([membersOf(ctx, room._id), ideasOf(ctx, room._id)]);
    const marks = await ctx.db
      .query("marks")
      .withIndex("by_room_round", (q) => q.eq("roomId", room._id).eq("round", room.round))
      .collect();
    const allVotes = (
      await Promise.all(
        Array.from({ length: room.round }, (_, i) =>
          ctx.db
            .query("votes")
            .withIndex("by_room_round", (q) => q.eq("roomId", room._id).eq("round", i + 1))
            .collect(),
        ),
      )
    ).flat();
    const fbs = await ctx.db
      .query("feedback")
      .withIndex("by_room_round", (q) => q.eq("roomId", room._id).eq("round", room.round))
      .collect();

    const collecting = room.phase === "collecting";
    const decided = room.phase === "decided";
    const axes = collecting ? [] : await axesOf(ctx, room);
    const nameOf = new Map(ms.map((m) => [m._id as string, m.name]));

    const results = [];
    for (let r = 1; r <= room.round; r++) {
      const closed = r < room.round || ["feedback", "revising", "tie", "decided"].includes(room.phase);
      const rv = allVotes.filter((x) => x.round === r);
      if (!closed || rv.length === 0) continue;
      const candidates: Id<"ideas">[] =
        r === room.round ? room.shortlist : list.filter((i) => i.round === r + 1 && i.parentId).map((i) => i.parentId!);
      results.push({
        round: r,
        voters: rv.length,
        threshold: threshold(rv.length),
        counts: tally(
          candidates,
          rv.map((x) => ({ memberId: x.memberId, approved: x.approved })),
        ),
      });
    }

    return {
      room: {
        code: room.code,
        title: room.title,
        theme: room.theme,
        teamAxes: room.axes,
        tieMode: room.tieMode,
        design: room.design ?? "simple",
        collectDeadline: room.collectDeadline,
        voteHours: room.voteHours,
        phase: room.phase,
        round: room.round,
        phaseDeadline: room.phaseDeadline ?? null,
        expiresAt: room.expiresAt ?? null,
        shortlist: room.shortlist as string[],
        excluded: room.excluded.map((e) => ({ id: e.ideaId as string, axisIds: e.axisIds })),
        tieIds: room.tieIds as string[],
        decidedIdeaId: room.decidedIdeaId ?? null,
        decidedBy: room.decidedBy ?? null,
        aiProblem: room.aiError
          ? room.aiError === AI_LIMIT_MESSAGE
            ? ("unavailable" as const)
            : ("error" as const)
          : null,
        aiNeedsRetry: aiStopped(room),
      },
      me: {
        id: me._id as string,
        name: me.name,
        isHost: me.isHost,
        mustHaves: me.mustHaves,
        ready: me.ready,
        assistLeft: Math.max(0, planOf(room.plan).assistPerMember - me.assistCount),
      },
      members: ms.map((m) => ({
        id: m._id as string,
        name: m.name,
        isHost: m.isHost,
        ready: m.ready,
        participant: room.participants.includes(m._id),
        ideaCount: list.filter((i) => i.memberId === m._id && i.round === 1).length,
        voted: allVotes.some((x) => x.memberId === m._id && x.round === room.round),
        feedbackSent: fbs.some((f) => f.memberId === m._id),
      })),
      axes: axes.map((a) => ({ ...a, ownerName: a.ownerId ? (nameOf.get(a.ownerId) ?? "") : undefined })),
      ideas: list
        .filter((i) => !collecting || i.memberId === me._id)
        .map((i) => ({
          id: i._id as string,
          round: i.round,
          parentId: (i.parentId as string | undefined) ?? null,
          title: i.title,
          body: i.body,
          summary: i.summary ?? null,
          mine: i.memberId === me._id,
          author: decided && i.memberId ? (nameOf.get(i.memberId) ?? null) : null,
        })),
      marks: marks.map((m) => ({ ideaId: m.ideaId as string, axisId: m.axisId, mark: m.mark, reason: m.reason })),
      myVote:
        (allVotes.find((x) => x.memberId === me._id && x.round === room.round)?.approved as string[] | undefined) ??
        null,
      results,
    };
  },
});
