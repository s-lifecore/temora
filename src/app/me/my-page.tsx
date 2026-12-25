"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuthActions } from "@convex-dev/auth/react";
import { useConvexAuth, useMutation, usePaginatedQuery, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import { errorText, loadSession, saveSession } from "@/lib/client";
import { formatDateTime } from "@/lib/time";
import { useJstDay } from "@/lib/use-jst-day";
import { ConfirmDialog } from "../confirm-dialog";
import { ExpiryNote } from "../expiry-note";
import { GoogleButton } from "../google-button";

export function MyPage() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  if (!isAuthenticated)
    return (
      <section className="card max-w-md space-y-3">
        <p className="text-sm leading-relaxed text-muted">
          ログインすると、自分が作った会議をどの端末からでも開けます。
        </p>
        <GoogleButton loading={isLoading} />
        <p className="hint leading-relaxed">
          ログインすると、
          <Link href="/terms" className="underline">
            利用規約
          </Link>
          と
          <Link href="/privacy" className="underline">
            プライバシーポリシー
          </Link>
          に同意したものとします。招待された会議には、ログインしなくても参加できます。
        </p>
      </section>
    );
  return <SignedIn />;
}

function SignedIn() {
  const router = useRouter();
  const { results, status, loadMore } = usePaginatedQuery(api.rooms.mine, {}, { initialNumItems: 30 });
  const me = useQuery(api.users.me);
  const quota = useQuery(api.rooms.myQuota, { today: useJstDay() });
  const openAsHost = useMutation(api.rooms.openAsHost);
  const { signOut } = useAuthActions();
  const deleteAccount = useMutation(api.users.deleteAccount);
  const [error, setError] = useState("");

  async function open(code: string) {
    setError("");
    try {
      const { memberId, token } = await openAsHost({ code, token: loadSession(code)?.token });
      saveSession(code, { memberId, token });
      router.push(`/r/${code}`);
    } catch (e) {
      setError(errorText(e));
    }
  }

  async function removeAccount() {
    setError("");
    try {
      await deleteAccount();
    } catch (e) {
      setError(errorText(e));
      return;
    }
    await signOut().catch(() => {});
  }

  return (
    <MyPageView
      name={me?.name ?? null}
      quota={quota ?? null}
      rooms={status === "LoadingFirstPage" ? undefined : results}
      onMore={status === "CanLoadMore" ? () => loadMore(30) : undefined}
      error={error}
      onOpen={open}
      onSignOut={() => void signOut()}
      onDelete={() => void removeAccount()}
    />
  );
}

type RoomItem = FunctionReturnType<typeof api.rooms.mine>["page"][number];

const PHASE: Record<RoomItem["phase"], string> = {
  collecting: "案を受付中",
  judging: "AI が照合中",
  voting: "承認を受付中",
  feedback: "意見を受付中",
  revising: "候補を改訂中",
  tie: "同数で並んでいます",
  decided: "決定",
};

export function MyPageView({
  name,
  quota,
  rooms,
  onMore,
  error,
  onOpen,
  onSignOut,
  onDelete,
}: {
  name: string | null;
  quota: { used: number; limit: number } | null;
  rooms: RoomItem[] | undefined;
  onMore?: () => void;
  error?: string;
  onOpen: (code: string) => void;
  onSignOut: () => void;
  onDelete: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const active = rooms?.filter((r) => r.phase !== "decided") ?? [];
  const decided = rooms?.filter((r) => r.phase === "decided") ?? [];
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <div className="min-w-0 space-y-8">
        {error && (
          <p className="text-sm text-x" role="alert">
            {error}
          </p>
        )}
        {rooms === undefined ? (
          <p className="text-sm text-muted">読み込み中…</p>
        ) : rooms.length === 0 ? (
          <section className="card space-y-3 text-sm">
            <p>まだ会議を作っていません。</p>
            <Link href="/#create" className="btn">
              会議を作る
            </Link>
          </section>
        ) : (
          <>
            <RoomSection title="進行中の会議" empty="進行中の会議はありません。" rooms={active} onOpen={onOpen} />
            <RoomSection title="決まった会議" empty="決まった会議はまだありません。" rooms={decided} onOpen={onOpen} />
            {onMore && (
              <button type="button" className="btn-ghost w-full" onClick={onMore}>
                もっと見る
              </button>
            )}
          </>
        )}
      </div>

      <aside className="space-y-4">
        {quota && (
          <section className="card space-y-3">
            <h2 className="font-bold">今日作れる会議</h2>
            <p className="text-2xl font-bold">
              あと{Math.max(0, quota.limit - quota.used)}
              <span className="text-sm font-normal text-muted"> / {quota.limit}</span>
            </p>
            <p className="hint">日本時間の0時に戻ります。</p>
            <Link href="/#create" className="btn w-full">
              会議を作る
            </Link>
          </section>
        )}
        <section className="card space-y-3 text-sm">
          <h2 className="font-bold">アカウント</h2>
          <p className="break-words">{name ?? "ログイン中"}</p>
          <button type="button" className="btn-ghost w-full" onClick={onSignOut}>
            ログアウト
          </button>
          <button type="button" className="text-xs text-x underline" onClick={() => setConfirming(true)}>
            アカウントを削除
          </button>
          {confirming && (
            <ConfirmDialog
              title="アカウントを削除しますか？"
              action="削除する"
              onConfirm={onDelete}
              onClose={() => setConfirming(false)}
            >
              <p>
                アカウントと、あなたが作った会議をすべて削除します。会議には、参加者全員の案や承認も含まれます。元に戻せません。
              </p>
            </ConfirmDialog>
          )}
        </section>
      </aside>
    </div>
  );
}

function RoomSection({
  title,
  empty,
  rooms,
  onOpen,
}: {
  title: string;
  empty: string;
  rooms: RoomItem[];
  onOpen: (code: string) => void;
}) {
  return (
    <section className="space-y-3">
      <h2 className="font-bold">{title}</h2>
      {rooms.length === 0 ? (
        <p className="text-sm text-muted">{empty}</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {rooms.map((r) => (
            <li key={r.code}>
              <button
                type="button"
                className="card flex h-full w-full flex-col items-start gap-2 text-left transition hover:border-accent"
                onClick={() => onOpen(r.code)}
              >
                <span className="flex flex-wrap gap-1.5 text-xs font-semibold">
                  <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-accent">{PHASE[r.phase]}</span>
                  {r.waitingForHost && (
                    <span className="rounded-full border border-x px-2.5 py-0.5 text-x">あなたの操作待ち</span>
                  )}
                </span>
                <span className="font-bold break-words">{r.title}</span>
                {r.decided && <span className="text-sm break-words">決まった案：{r.decided}</span>}
                <span className="mt-auto flex flex-col gap-1 text-xs text-muted">
                  <span>
                    {r.phase !== "decided" && r.deadline
                      ? `締切 ${formatDateTime(r.deadline)}`
                      : `作成 ${formatDateTime(r.createdAt)}`}
                  </span>
                  <ExpiryNote at={r.expiresAt} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
