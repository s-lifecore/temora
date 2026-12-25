"use client";

import { useState } from "react";
import type { HelpKey } from "./help";
import { Info } from "./info";

export type Series = { label: string; color: string; values: number[] };

const W = 360;
const H = 150;
const PAD = { top: 12, right: 12, bottom: 24, left: 34 };

export function niceMax(max: number): number {
  if (max <= 4) return 4;
  const base = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 6, 8, 10].map((m) => m * base).find((m) => m >= max && m % 2 === 0) ?? max;
}

const compact = new Intl.NumberFormat("ja-JP", { notation: "compact" });
const short = (day: string) => `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`;

export function LineChart({ title, days, series }: { title: HelpKey; days: string[]; series: Series[] }) {
  const [active, setActive] = useState<number | null>(null);
  const last = days.length - 1;
  const top = niceMax(Math.max(...series.flatMap((s) => s.values)));
  const x = (i: number) => PAD.left + (i / last) * (W - PAD.left - PAD.right);
  const y = (v: number) => PAD.top + (1 - v / top) * (H - PAD.top - PAD.bottom);
  const labels = days.length <= 7 ? days.map((_, i) => i) : [0, Math.round(last / 3), Math.round((last * 2) / 3), last];

  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    const i = Math.round(((px - PAD.left) / (W - PAD.left - PAD.right)) * last);
    setActive(Math.min(last, Math.max(0, i)));
  };

  return (
    <figure className="card space-y-2">
      <figcaption className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <span className="text-sm font-semibold">
          {title}
          <Info of={title} />
        </span>
        {series.length > 1 && (
          <span className="flex gap-3 text-xs text-muted">
            {series.map((s) => (
              <span key={s.label} className="flex items-center gap-1.5">
                <span className="h-0.5 w-4 rounded" style={{ background: s.color }} />
                {s.label}
              </span>
            ))}
          </span>
        )}
      </figcaption>
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="block w-full touch-pan-y outline-offset-2"
          role="img"
          aria-label={`${title}の折れ線グラフ。左右の矢印キーで日ごとの値を確認できます`}
          tabIndex={0}
          onPointerMove={pick}
          onPointerDown={pick}
          onPointerLeave={() => setActive(null)}
          onFocus={() => setActive((a) => a ?? last)}
          onBlur={() => setActive(null)}
          onKeyDown={(e) => {
            const step = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
            if (!step) return;
            e.preventDefault();
            setActive((a) => Math.min(last, Math.max(0, (a ?? last) + step)));
          }}
        >
          {[0, top / 2, top].map((v) => (
            <g key={v}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke="var(--line)" />
              <text x={PAD.left - 7} y={y(v) + 4} textAnchor="end" fontSize="12" fill="var(--muted)">
                {compact.format(v)}
              </text>
            </g>
          ))}
          {labels.map((i) => (
            <text
              key={i}
              x={x(i)}
              y={H - 5}
              textAnchor={i === last ? "end" : i === 0 ? "start" : "middle"}
              fontSize="12"
              fill="var(--muted)"
            >
              {short(days[i])}
            </text>
          ))}
          {active !== null && (
            <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={H - PAD.bottom} stroke="var(--muted)" />
          )}
          {series.map((s) => (
            <polyline
              key={s.label}
              points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")}
              fill="none"
              stroke={s.color}
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}
          {series.map((s) => (
            <circle
              key={s.label}
              cx={x(active ?? last)}
              cy={y(s.values[active ?? last])}
              r="4.5"
              fill={s.color}
              stroke="var(--card)"
              strokeWidth="2"
            />
          ))}
        </svg>
        {active !== null && (
          <div
            role="status"
            className="pointer-events-none absolute top-0 rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs whitespace-nowrap shadow-sm"
            style={
              active > last / 2
                ? { right: `${100 - (x(active) / W) * 100 + 2}%` }
                : { left: `${(x(active) / W) * 100 + 2}%` }
            }
          >
            <p className="text-muted">{short(days[active])}</p>
            {series.map((s) => (
              <p key={s.label} className="flex items-center gap-1.5">
                <span className="h-0.5 w-3 rounded" style={{ background: s.color }} />
                <b>{s.values[active].toLocaleString()}</b>
                <span className="text-muted">{s.label}</span>
              </p>
            ))}
          </div>
        )}
      </div>
      <details className="text-xs text-muted">
        <summary className="cursor-pointer">表で見る</summary>
        <div className="mt-2 max-h-52 overflow-auto">
          <table className="w-full text-right tabular-nums">
            <thead>
              <tr>
                <th className="text-left font-normal">日付</th>
                {series.map((s) => (
                  <th key={s.label} className="font-normal">
                    {s.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {days.map((day, i) => (
                <tr key={day} className="border-t border-line">
                  <td className="py-0.5 text-left">{short(day)}</td>
                  {series.map((s) => (
                    <td key={s.label}>{s.values[i].toLocaleString()}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
