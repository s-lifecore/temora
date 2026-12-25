"use client";

import { useState } from "react";
import type { Id } from "../../../convex/_generated/dataModel";
import { costNano } from "@/lib/ai-cost";
import { daysUntil } from "@/lib/time";
import { useJstDay } from "@/lib/use-jst-day";
import { DashboardLayout, Inquiries, type Inquiry } from "./admin";
import { StatsView } from "./stats";

const inquiry = (n: number, kind: Inquiry["kind"], message: string, name?: string, done = false): Inquiry => ({
  _id: `sample-${n}` as Id<"inquiries">,
  _creationTime: Date.now() - n * 5 * 3_600_000,
  kind,
  name,
  email: `sample${n}@example.com`,
  message,
  done,
});

const INQUIRIES = () => [
  inquiry(1, "bug", "スマホで案の締切を選ぶと、画面が少しずれます。\n機種は見本です。", "見本 一郎"),
  inquiry(2, "business", "ハッカソンで20チームほどが使う場合、まとめて会議を作れますか？"),
  inquiry(3, "request", "決まった結果を画像で保存したいです。", "見本 花子", true),
];

const LIMIT = 300;
const PRICE = { input: costNano("claude-haiku-5-5", 1, 0) ?? 0, output: costNano("claude-haiku-5-5", 0, 1) ?? 0 };

export function Sample() {
  const today = useJstDay();
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [items, setItems] = useState(INQUIRIES);
  const [done, setDone] = useState(false);

  const daily = daysUntil(today, days).map((day) => {
    const n = Date.parse(day) / 86_400_000;
    const created = Math.round(3 + 2 * Math.sin(n / 3) + (n % 3));
    const ai = created * 9 + (n % 7) * 3;
    return { day, created, decided: Math.round(created * 0.7), ai, input: ai * 1100, output: ai * 900 };
  });
  const sum = (key: "created" | "decided" | "input" | "output") => daily.reduce((total, d) => total + d[key], 0);
  const [created, decided] = [sum("created"), sum("decided")];
  const usage = (kind: "assist" | "judge" | "revise", share: number) => {
    const [input, output] = [Math.round(sum("input") * share), Math.round(sum("output") * share)];
    return {
      [`ai:input:${kind}`]: input,
      [`ai:output:${kind}`]: output,
      [`ai:nano:${kind}`]: input * PRICE.input + output * PRICE.output,
    };
  };
  const closed = Math.round((created + decided) / 2);
  const most = Math.round(decided * 0.2);
  const roulette = Math.round(decided * 0.1);

  return (
    <DashboardLayout
      stats={
        <StatsView
          days={days}
          onDays={setDays}
          overview={{ openInquiries: items.filter((i) => !i.done).length, stalledRooms: 1, aiLimit: LIMIT }}
          stats={{
            daily,
            totals: {
              created,
              closed,
              closedMembers: Math.round(closed * 4.6),
              closedIdeas: Math.round(closed * 8.2),
              revised: Math.round(closed * 0.15),
              "decided:approval": decided - most - roulette,
              "decided:most": most,
              "decided:roulette": roulette,
              "limit:rooms": days / 7 > 2 ? 6 : 1,
              "limit:ideas": 2,
              ...usage("assist", 0.3),
              ...usage("judge", 0.6),
              ...usage("revise", 0.1),
            },
          }}
        />
      }
    >
      <Inquiries
        items={items.filter((i) => i.done === done)}
        done={done}
        onFilter={setDone}
        onDone={(i) => setItems(items.map((x) => (x._id === i._id ? { ...x, done: !x.done } : x)))}
        onRemove={(i) => setItems(items.filter((x) => x._id !== i._id))}
      />
    </DashboardLayout>
  );
}
