"use client";

import { useId } from "react";
import { HELP, type HelpKey } from "./help";

const WIDTH = 272;
const GAP = 8;

export function Info({ of }: { of: HelpKey }) {
  const id = useId();
  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        aria-label={`「${of}」の説明`}
        className="-my-1.5 inline-flex size-6 items-center justify-center rounded-full align-middle text-muted hover:text-fg"
      >
        <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
          <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" strokeWidth="1.3" />
          <circle cx="8" cy="4.8" r="1" fill="currentColor" />
          <path d="M8 7.3v4.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>
      <span
        id={id}
        popover="auto"
        role="note"
        className="absolute inset-auto m-0 rounded-xl border border-line bg-card p-3 text-left text-xs leading-relaxed font-normal whitespace-pre-line text-fg shadow-lg"
        style={{ width: WIDTH }}
        onBeforeToggle={(e) => {
          const box = document.querySelector(`[popovertarget="${CSS.escape(id)}"]`)?.getBoundingClientRect();
          if (e.newState !== "open" || !box) return;
          const page = document.documentElement.clientWidth;
          const left = Math.min(Math.max(GAP, box.left + box.width / 2 - WIDTH / 2), page - WIDTH - GAP);
          const above = box.bottom > window.innerHeight * 0.6;
          const { style } = e.currentTarget;
          style.left = `${left + window.scrollX}px`;
          style.top = `${(above ? box.top - GAP : box.bottom + GAP) + window.scrollY}px`;
          style.transform = above ? "translateY(-100%)" : "";
        }}
      >
        <b className="mb-1 block">{of}</b>
        {HELP[of]}
      </span>
    </>
  );
}
