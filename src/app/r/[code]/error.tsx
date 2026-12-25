"use client";

import Link from "next/link";
import { SiteFooter } from "../../site-footer";
import { SiteHeader } from "../../site-header";

export default function RoomError() {
  return (
    <div data-design="simple" className="min-h-screen">
      <SiteHeader room />
      <main className="mx-auto max-w-md px-4 py-16">
        <section className="card space-y-3 text-center">
          <h1 className="text-xl font-bold">会議を表示できません</h1>
          <p className="text-sm leading-relaxed text-muted">
            会議が削除されたか、参加情報が見つかりません。ホストに確認するか、時間をおいてもう一度開いてください。
          </p>
          <Link href="/" className="btn inline-flex">
            トップに戻る
          </Link>
        </section>
        <SiteFooter />
      </main>
    </div>
  );
}
