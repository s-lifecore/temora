"use client";

import Link from "next/link";
import { useAction, useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useMemo, useState, useSyncExternalStore } from "react";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import {
  errorText,
  parseSession,
  readSessionRaw,
  saveSession,
  subscribeSession,
  unwrap,
  type Session,
} from "@/lib/client";
import { Collecting } from "./collecting";
import { Header } from "./header";
import { Decided, Feedback, Tie, Working } from "./phases";
import { Voting } from "./voting";
import { SiteFooter } from "../../site-footer";
import { SiteHeader } from "../../site-header";
import { DeleteRoom } from "./delete-room";
import { ThemeDecor, ThemeDecorPeek } from "../../theme-decor";

export type RoomView = FunctionReturnType<typeof api.rooms.view>;

export type Act = ReturnType<typeof useAct>;

function useAct(code: string, token: string) {
  const s = { code, token };
  const saveIdea = useMutation(api.rooms.saveIdea);
  const deleteIdea = useMutation(api.rooms.deleteIdea);
  const updateMe = useMutation(api.rooms.updateMe);
  const vote = useMutation(api.rooms.vote);
  const sendFeedback = useMutation(api.rooms.sendFeedback);
  const host = useMutation(api.rooms.host);
  const assist = useAction(api.ai.assist);
  const manualJudge = useMutation(api.rooms.manualJudge);
  const skipRevision = useMutation(api.rooms.skipRevision);
  return {
    saveIdea: (d: { id?: string; title: string; body: string }) =>
      saveIdea({
        ...s,
        id: d.id as Id<"ideas"> | undefined,
        title: d.title,
        body: d.body,
      }).then(unwrap),
    deleteIdea: (id: string) => deleteIdea({ ...s, id: id as Id<"ideas"> }),
    updateMe: (p: { mustHaves?: string[]; ready?: boolean }) => updateMe({ ...s, ...p }),
    vote: (approved: string[]) => vote({ ...s, approved: approved as Id<"ideas">[] }),
    feedback: (text: string) => sendFeedback({ ...s, text }),
    host: (action: "close" | "retry" | "pick", ideaId?: string) =>
      host({ ...s, action, ideaId: ideaId as Id<"ideas"> | undefined }),
    assist: (text: string) => assist({ ...s, text }),
    manualJudge: (marks: { ideaId: string; axisId: string; mark: "o" | "d" | "x" }[]) =>
      manualJudge({ ...s, marks: marks.map((m) => ({ ...m, ideaId: m.ideaId as Id<"ideas"> })) }),
    skipRevision: () => skipRevision(s),
  };
}

export function Room({ code }: { code: string }) {
  const raw = useSyncExternalStore(
    subscribeSession,
    () => readSessionRaw(code),
    () => undefined,
  );
  const session = useMemo(() => (raw === undefined ? undefined : parseSession(raw)), [raw]);

  if (session === undefined) return null;
  if (!session) return <Join code={code} onJoined={(s) => saveSession(code, s)} />;
  return <Joined code={code} session={session} />;
}

function Joined({ code, session }: { code: string; session: Session }) {
  const view = useQuery(api.rooms.view, { code, token: session.token });
  const act = useAct(code, session.token);

  if (!view)
    return <main className="mx-auto max-w-3xl px-4 py-10 text-sm text-muted lg:max-w-6xl lg:px-6">読み込み中…</main>;

  const p = view.room.phase;
  return (
    <div data-design={view.room.design} className="min-h-screen">
      <SiteHeader wide room />
      <ThemeDecor design={view.room.design} />
      <main className="mx-auto max-w-3xl px-4 py-8 lg:max-w-6xl lg:px-6 lg:py-10">
        <div className="space-y-5 lg:grid lg:grid-cols-[19rem_minmax(0,1fr)] lg:items-start lg:gap-6 lg:space-y-0">
          <div className="lg:sticky lg:top-6">
            <ThemeDecorPeek design={view.room.design} />
            <Header view={view} />
          </div>
          <div className="min-w-0 space-y-5">
            {p === "collecting" && <Collecting view={view} act={act} />}
            {(p === "judging" || p === "revising") && <Working view={view} act={act} />}
            {p === "voting" && <Voting view={view} act={act} />}
            {p === "feedback" && <Feedback view={view} act={act} />}
            {p === "tie" && <Tie view={view} act={act} />}
            {p === "decided" && <Decided view={view} />}
            {view.me.isHost && <DeleteRoom code={code} token={session.token} title={view.room.title} />}
          </div>
        </div>
        <SiteFooter />
      </main>
    </div>
  );
}

function Join({ code, onJoined }: { code: string; onJoined: (s: Session) => void }) {
  const info = useQuery(api.rooms.joinInfo, { code });
  const join = useMutation(api.rooms.join);
  const openAsHost = useMutation(api.rooms.openAsHost);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <div data-design={info?.design ?? "simple"} className="min-h-screen">
      <SiteHeader wide room />
      <ThemeDecor design={info?.design ?? "simple"} />
      <main className="mx-auto max-w-md px-4 py-12 lg:max-w-4xl lg:py-20">
        <ThemeDecorPeek design={info?.design ?? "simple"} />
        <div className="card space-y-4 lg:p-8">
          {info === undefined && <p className="text-sm text-muted">読み込み中…</p>}
          {info === null && <p className="text-sm text-x">会議が見つかりません。コードを確認してください。</p>}
          {info && (
            <div className="grid gap-4 lg:grid-cols-2 lg:gap-12">
              <div>
                <h1 className="text-xl font-bold lg:text-2xl">{info.title}</h1>
                {info.theme && <p className="mt-1 text-sm whitespace-pre-wrap text-muted">{info.theme}</p>}
              </div>
              {info.owned ? (
                <div className="space-y-3">
                  <p className="text-sm">あなたが作った会議です。この端末でもホストとして開けます。</p>
                  <button
                    className="btn w-full"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      setError("");
                      try {
                        onJoined(await openAsHost({ code }));
                      } catch (err) {
                        setError(errorText(err));
                        setBusy(false);
                      }
                    }}
                  >
                    ホストとして開く
                  </button>
                </div>
              ) : info.open ? (
                <form
                  className="space-y-3"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setBusy(true);
                    try {
                      onJoined(unwrap(await join({ code, name })));
                    } catch (err) {
                      setError(errorText(err));
                      setBusy(false);
                    }
                  }}
                >
                  <label className="label" htmlFor="f1">
                    あなたの名前
                  </label>
                  <input
                    id="f1"
                    className="input"
                    required
                    maxLength={30}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                  <button className="btn w-full" disabled={busy}>
                    参加する
                  </button>
                  <p className="hint leading-relaxed">
                    参加すると、
                    <Link href="/terms" className="underline">
                      利用規約
                    </Link>
                    と
                    <Link href="/privacy" className="underline">
                      プライバシーポリシー
                    </Link>
                    に同意したものとします。名前はニックネームでもかまいません。
                  </p>
                </form>
              ) : (
                <p className="text-sm text-muted">案の受付が終わったため、新しく参加できません。</p>
              )}
            </div>
          )}
          {error && <p className="text-sm text-x">{error}</p>}
        </div>
        <SiteFooter />
      </main>
    </div>
  );
}
