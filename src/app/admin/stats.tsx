"use client";

import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import { YEN_PER_DOLLAR, nanoToYen } from "@/lib/ai-cost";
import { useJstDay } from "@/lib/use-jst-day";
import type { HelpKey } from "./help";
import { Info } from "./info";
import { LineChart } from "./line-chart";

type Overview = FunctionReturnType<typeof api.admin.overview>;
type StatsData = FunctionReturnType<typeof api.admin.stats>;
type Days = 7 | 30 | 90;

export function Stats() {
  const [days, setDays] = useState<Days>(30);
  const today = useJstDay();
  const overview = useQuery(api.admin.overview);
  const stats = useQuery(api.admin.stats, { days, today });
  return <StatsView overview={overview} stats={stats} days={days} onDays={setDays} />;
}

const DECIDED = [
  ["decided:approval", "承認"],
  ["decided:most", "最多票"],
  ["decided:roulette", "ルーレット"],
  ["decided:manual", "ホスト"],
] as const;

const AI_KINDS = [
  ["assist", "AI で整える"],
  ["judge", "判定"],
  ["revise", "改訂"],
] as const;

const LIMITS = [
  ["limit:rooms", "1日の会議数"],
  ["limit:members", "会議の人数"],
  ["limit:ideas", "1人の案の数"],
  ["limit:assistMember", "AI で整える（1人）"],
  ["limit:assistRoom", "AI で整える（会議）"],
  ["limit:judge", "判定・改訂（会議）"],
  ["limit:aiDaily", "サイト全体の AI"],
] as const;

export function StatsView({
  overview,
  stats,
  days,
  onDays,
}: {
  overview: Overview | undefined;
  stats: StatsData | undefined;
  days: Days;
  onDays: (d: Days) => void;
}) {
  const [view, setView] = useState<"numbers" | "chart">("numbers");
  if (!overview) return <p className="text-sm text-muted">読み込み中…</p>;
  const aiToday = stats?.daily.at(-1)?.ai;

  return (
    <div className="space-y-5">
      <section className="space-y-3">
        <h2 className="font-bold">要対応</h2>
        <div className="grid grid-cols-3 gap-2">
          <Tile label="未対応の問い合わせ" value={plus(overview.openInquiries)} alert={overview.openInquiries > 0} />
          <Tile label="AI が止まっている会議" value={plus(overview.stalledRooms)} alert={overview.stalledRooms > 0} />
          <Tile
            label="今日の AI 利用"
            value={aiToday ?? "–"}
            note={`/ ${overview.aiLimit}回`}
            alert={aiToday !== undefined && aiToday >= overview.aiLimit * 0.8}
          />
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">使われ方</h2>
          <div className="flex flex-wrap gap-2">
            <Switch
              label="期間"
              value={days}
              options={[
                [7, "7日"],
                [30, "30日"],
                [90, "90日"],
              ]}
              onChange={onDays}
            />
            <Switch
              label="表示"
              value={view}
              options={[
                ["numbers", "数字"],
                ["chart", "グラフ"],
              ]}
              onChange={setView}
            />
          </div>
        </div>
        {!stats ? (
          <p className="text-sm text-muted">読み込み中…</p>
        ) : view === "numbers" ? (
          <Numbers totals={stats.totals} />
        ) : (
          <Charts daily={stats.daily} />
        )}
      </section>
    </div>
  );
}

const plus = (n: number) => (n >= 100 ? "100+" : n);
const ratio = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "–");
const average = (a: number, b: number) => (b ? (a / b).toFixed(1) : "–");

const yen = (nano: number) => {
  const value = nanoToYen(nano);
  return `${value.toLocaleString("ja-JP", { maximumFractionDigits: value < 10 ? 2 : 0 })}円`;
};

function Numbers({ totals }: { totals: StatsData["totals"] }) {
  const n = (key: keyof StatsData["totals"]) => totals[key] ?? 0;
  const tokens = (type: "input" | "output" | "nano") =>
    AI_KINDS.reduce((sum, [kind]) => sum + n(`ai:${type}:${kind}`), 0);
  const nano = tokens("nano");
  const decided = DECIDED.reduce((sum, [key]) => sum + n(key), 0);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Tile label="作った会議" value={n("created")} />
        <Tile label="決定した会議" value={decided} />
        <Tile label="決定まで進んだ割合" value={ratio(decided, n("closed"))} note="受付を終えた会議のうち" />
        <Tile label="平均の人数" value={average(n("closedMembers"), n("closed"))} />
        <Tile label="平均の案の数" value={average(n("closedIdeas"), n("closed"))} />
        <Tile label="やり直しの割合" value={ratio(n("revised"), n("closed"))} note="受付を終えた会議のうち" />
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Breakdown title="決まり方" rows={DECIDED.map(([key, label]) => [label, n(key)])} />
        <Breakdown title="上限に当たった回数" rows={LIMITS.map(([key, label]) => [label, n(key)])} />
      </div>
      <h3 className="pt-2 text-sm font-bold">AI のトークンと費用</h3>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
        <Tile label="入力トークン" value={tokens("input").toLocaleString()} />
        <Tile label="出力トークン" value={tokens("output").toLocaleString()} />
        <Tile label="費用の目安" value={yen(nano)} note={`$${(nano / 1e9).toFixed(4)}`} />
        <Tile
          label="1会議あたり"
          value={n("closed") ? yen(nano / n("closed")) : "–"}
          note="受付を終えた会議で割った額"
        />
      </div>
      <Breakdown title="費用の内訳" rows={AI_KINDS.map(([kind, label]) => [label, yen(n(`ai:nano:${kind}`))])} />
      <p className="text-xs leading-relaxed text-muted">
        費用は公式の単価からの計算で、1ドル{YEN_PER_DOLLAR}円で換算。請求額は Anthropic Console で確認してください。
        {n("ai:unpriced") > 0 && `単価を登録していないモデルの${n("ai:unpriced")}回分は、費用に入っていません。`}
      </p>
    </div>
  );
}

function Charts({ daily }: { daily: StatsData["daily"] }) {
  const days = daily.map((d) => d.day);
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <LineChart
        title="会議の数"
        days={days}
        series={[
          { label: "作った", color: "var(--series-1)", values: daily.map((d) => d.created) },
          { label: "決定した", color: "var(--series-2)", values: daily.map((d) => d.decided) },
        ]}
      />
      <LineChart
        title="AI の利用回数"
        days={days}
        series={[{ label: "回", color: "var(--series-1)", values: daily.map((d) => d.ai) }]}
      />
      <LineChart
        title="AI のトークン数"
        days={days}
        series={[
          { label: "入力", color: "var(--series-1)", values: daily.map((d) => d.input) },
          { label: "出力", color: "var(--series-2)", values: daily.map((d) => d.output) },
        ]}
      />
    </div>
  );
}

function Tile({
  label,
  value,
  note,
  alert,
}: {
  label: HelpKey;
  value: React.ReactNode;
  note?: string;
  alert?: boolean;
}) {
  return (
    <div className={`rounded-xl border bg-card p-3 ${alert ? "border-x" : "border-line"}`}>
      <p className="text-xs leading-snug text-muted">
        {alert && <span className="font-bold text-x">！</span>}
        {label}
        <Info of={label} />
      </p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
      {note && <p className="text-xs text-muted">{note}</p>}
    </div>
  );
}

function Breakdown({ title, rows }: { title: HelpKey; rows: [HelpKey, React.ReactNode][] }) {
  return (
    <div className="rounded-xl border border-line bg-card p-3 text-sm">
      <h3 className="mb-1 text-xs text-muted">
        {title}
        <Info of={title} />
      </h3>
      <dl>
        {rows.map(([label, count]) => (
          <div key={label} className="flex justify-between gap-3 py-0.5">
            <dt>
              {label}
              <Info of={label} />
            </dt>
            <dd className="font-semibold tabular-nums">{count}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Switch<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg border border-line bg-card p-0.5 text-xs">
      {options.map(([id, text]) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={`rounded-md px-2.5 py-1 font-semibold ${value === id ? "bg-accent text-card" : "text-muted"}`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
