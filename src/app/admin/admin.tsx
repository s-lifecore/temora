"use client";

import { useAuthActions } from "@convex-dev/auth/react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { Doc } from "../../../convex/_generated/dataModel";
import { errorText } from "@/lib/client";
import { INQUIRY_KINDS } from "@/lib/inquiry";
import { formatDateTime } from "@/lib/time";
import { ConfirmDialog } from "../confirm-dialog";
import { ExpiryNote } from "../expiry-note";
import { GoogleButton } from "../google-button";
import { Stats } from "./stats";

export function Admin() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const status = useQuery(api.admin.status, isAuthenticated ? {} : "skip");
  const { signOut } = useAuthActions();

  if (!isAuthenticated)
    return (
      <section className="card max-w-md space-y-3">
        <GoogleButton loading={isLoading} />
      </section>
    );
  if (status === undefined) return <p className="text-sm text-muted">読み込み中…</p>;
  return (
    <div className="space-y-5">
      {status === "none" && <p className="card max-w-md text-sm">このアカウントでは開けません。</p>}
      {status === "needsCode" && <CodeForm />}
      {status === "ok" && <Dashboard />}
      <p className="text-center">
        <button type="button" className="text-xs text-muted underline" onClick={() => signOut()}>
          ログアウト
        </button>
      </p>
    </div>
  );
}

function CodeForm() {
  const requestCode = useMutation(api.admin.requestCode);
  const verifyCode = useMutation(api.admin.verifyCode);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMessage("");
    try {
      await fn();
    } catch (e) {
      setMessage(errorText(e));
    }
    setBusy(false);
  };
  const request = () =>
    run(async () => {
      await requestCode();
      setSent(true);
      setCode("");
    });

  return (
    <section className="card max-w-md space-y-4">
      <h2 className="font-bold">確認コード</h2>
      {!sent ? (
        <button type="button" className="btn w-full" disabled={busy} onClick={request}>
          Discord にコードを送る
        </button>
      ) : (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              if (!(await verifyCode({ code })))
                setMessage("コードが違うか、期限が切れています。5回間違えたときは送り直してください");
            });
          }}
        >
          <label className="label" htmlFor="code">
            Discord に届いた6桁のコード
          </label>
          <input
            id="code"
            className="input text-center font-mono text-lg tracking-widest"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <button className="btn w-full" disabled={busy || code.length !== 6}>
            開く
          </button>
          <button type="button" className="text-xs text-muted underline" disabled={busy} onClick={request}>
            コードを送り直す
          </button>
        </form>
      )}
      {message && (
        <p className="text-sm text-x" role="alert">
          {message}
        </p>
      )}
    </section>
  );
}

function Dashboard() {
  const [done, setDone] = useState(false);
  const items = useQuery(api.admin.inquiries, { done });
  const update = useMutation(api.admin.setDone);
  const remove = useMutation(api.admin.removeInquiry);
  const [error, setError] = useState("");
  const run = (p: Promise<unknown>) => {
    setError("");
    p.catch((e) => setError(errorText(e)));
  };

  return (
    <DashboardLayout stats={<Stats />}>
      <Inquiries
        items={items}
        done={done}
        onFilter={setDone}
        error={error}
        onDone={(i) => run(update({ id: i._id, done: !i.done }))}
        onRemove={(i) => run(remove({ id: i._id }))}
      />
    </DashboardLayout>
  );
}

export function DashboardLayout({ stats, children }: { stats: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="min-w-0">{stats}</div>
      <section className="min-w-0 space-y-3">{children}</section>
    </div>
  );
}

export function Inquiries({
  items,
  done,
  onFilter,
  error,
  onDone,
  onRemove,
}: {
  items: Inquiry[] | undefined;
  done: boolean;
  onFilter: (done: boolean) => void;
  error?: string;
  onDone: (i: Inquiry) => void;
  onRemove: (i: Inquiry) => void;
}) {
  const [removing, setRemoving] = useState<Inquiry | null>(null);
  return (
    <>
      <h2 className="font-bold">お問い合わせ</h2>
      <div className="flex gap-2" role="group" aria-label="お問い合わせの絞り込み">
        {[false, true].map((d) => (
          <button
            key={String(d)}
            type="button"
            aria-pressed={done === d}
            className={done === d ? "btn" : "btn-ghost"}
            onClick={() => onFilter(d)}
          >
            {d ? "対応済み" : "未対応"}
          </button>
        ))}
      </div>
      {error && <p className="text-sm text-x">{error}</p>}
      {items && <InquiryList items={items} onDone={onDone} onRemove={setRemoving} />}
      {removing && (
        <ConfirmDialog
          title="お問い合わせを削除しますか？"
          action="削除する"
          onConfirm={() => onRemove(removing)}
          onClose={() => setRemoving(null)}
        >
          <p className="line-clamp-3 rounded-xl border border-line p-3 break-words text-muted">
            <b className="text-fg">{INQUIRY_KINDS[removing.kind]}</b>：{removing.message}
          </p>
          <p>削除すると、元に戻せません。</p>
        </ConfirmDialog>
      )}
    </>
  );
}

export type Inquiry = Doc<"inquiries">;

function InquiryList({
  items,
  onDone,
  onRemove,
}: {
  items: Inquiry[];
  onDone: (i: Inquiry) => void;
  onRemove: (i: Inquiry) => void;
}) {
  if (items.length === 0) return <p className="card text-sm text-muted">ありません。</p>;
  return (
    <ul className="grid items-start gap-3 md:grid-cols-2 lg:grid-cols-1">
      {items.map((i) => (
        <li key={i._id} className="card space-y-3 text-sm">
          <div className="flex flex-wrap justify-between gap-2">
            <span className="font-bold">{INQUIRY_KINDS[i.kind]}</span>
            <span className="text-xs text-muted">{formatDateTime(i._creationTime)}</span>
          </div>
          <p className="leading-relaxed break-words whitespace-pre-wrap">{i.message}</p>
          <p className="text-xs break-all text-muted">
            {i.name ?? "（名前なし）"}・{i.email}
          </p>
          {i.expiresAt && (
            <p className="text-xs text-muted">
              <ExpiryNote at={i.expiresAt} />
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <a
              className="btn"
              href={`mailto:${encodeURIComponent(i.email)}?subject=${encodeURIComponent("Temora へのお問い合わせについて")}`}
            >
              メールで返信
            </a>
            <button type="button" className="btn-ghost" onClick={() => onDone(i)}>
              {i.done ? "未対応に戻す" : "対応済みにする"}
            </button>
            <button type="button" className="ml-auto text-xs text-x underline" onClick={() => onRemove(i)}>
              削除
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}
