"use client";

import { expiresSoon, expiryDate } from "@/lib/retention";
import { useJstDay } from "@/lib/use-jst-day";

export function ExpiryNote({ at }: { at: number | null }) {
  useJstDay();
  if (!at) return null;
  return (
    <span className={expiresSoon(at) ? "font-semibold text-x" : undefined}>{expiryDate(at)} に自動で削除されます</span>
  );
}
