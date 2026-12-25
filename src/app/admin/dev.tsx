"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { Admin } from "./admin";

const Sample = dynamic(() => import("./sample").then((m) => m.Sample), { ssr: false });

export function DevAdmin() {
  const [real, setReal] = useState(false);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-line p-3 text-sm">
        <p>
          <b>開発モード</b>：{real ? "開発環境のデータ（ログインが必要）" : "見本データ（保存されません）"}
        </p>
        <button type="button" className="text-xs text-muted underline" onClick={() => setReal(!real)}>
          {real ? "見本データに戻す" : "開発環境のデータを見る"}
        </button>
      </div>
      {real ? <Admin /> : <Sample />}
    </div>
  );
}
