"use client";

import { useMutation } from "convex/react";
import Link from "next/link";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import { errorText } from "@/lib/client";
import { INQUIRY_KINDS, type InquiryKind } from "@/lib/inquiry";

const EMPTY = { kind: "question" as InquiryKind, name: "", email: "", message: "", website: "" };

export function ContactForm() {
  const send = useMutation(api.contact.send);
  const [form, setForm] = useState(EMPTY);
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  if (status === "sent")
    return (
      <section className="card space-y-3 text-center" role="status">
        <p className="font-bold">送信しました</p>
        <p className="text-sm text-muted">
          お問い合わせありがとうございます。返信が必要な内容には、メールでお答えします。
        </p>
        <button
          type="button"
          className="btn-ghost"
          onClick={() => {
            setForm(EMPTY);
            setStatus("idle");
          }}
        >
          続けて送る
        </button>
      </section>
    );

  return (
    <form
      className="card space-y-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setStatus("sending");
        setError("");
        try {
          await send(form);
          setStatus("sent");
        } catch (err) {
          setError(errorText(err));
          setStatus("idle");
        }
      }}
    >
      <div>
        <label className="label" htmlFor="kind">
          種別
        </label>
        <select
          id="kind"
          className="input"
          value={form.kind}
          onChange={(e) => set("kind", e.target.value as InquiryKind)}
        >
          {Object.entries(INQUIRY_KINDS).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div>
          <label className="label" htmlFor="name">
            お名前（任意）
          </label>
          <input
            id="name"
            className="input"
            maxLength={50}
            autoComplete="name"
            value={form.name}
            onChange={(e) => set("name", e.target.value)}
          />
        </div>
        <div>
          <label className="label" htmlFor="email">
            メールアドレス
          </label>
          <input
            id="email"
            type="email"
            className="input"
            required
            maxLength={254}
            autoComplete="email"
            value={form.email}
            onChange={(e) => set("email", e.target.value)}
          />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="message">
          お問い合わせ内容
        </label>
        <textarea
          id="message"
          className="input min-h-40"
          required
          maxLength={2000}
          value={form.message}
          onChange={(e) => set("message", e.target.value)}
        />
        <p className="hint mt-1">不具合の場合は、使った端末とブラウザ、起きたことを書いてもらえると助かります。</p>
      </div>
      <div className="hidden" aria-hidden>
        <label htmlFor="website">この欄は空のままにしてください</label>
        <input
          id="website"
          tabIndex={-1}
          autoComplete="off"
          value={form.website}
          onChange={(e) => set("website", e.target.value)}
        />
      </div>
      <p className="hint">
        入力した内容は、
        <Link href="/privacy" className="underline">
          プライバシーポリシー
        </Link>
        に従って取り扱います。
      </p>
      {error && (
        <p className="text-sm text-x" role="alert">
          {error}
        </p>
      )}
      <button className="btn w-full" disabled={status === "sending"}>
        {status === "sending" ? "送信しています…" : "送信する"}
      </button>
    </form>
  );
}
