"use client";

import Link from "next/link";
import { useConvexAuth } from "convex/react";
import { billingVisible } from "@/lib/billing";

export function SiteHeader({ wide, room }: { wide?: boolean; room?: boolean }) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const link = "rounded-lg px-2 py-1.5 whitespace-nowrap hover:bg-accent-soft sm:px-3";
  return (
    <header className="relative z-10 border-b border-line bg-card">
      <div
        className={`mx-auto flex h-13 items-center justify-between gap-3 px-4 text-sm lg:px-6 ${wide ? "max-w-6xl" : "max-w-5xl"}`}
      >
        <Link href="/" className="font-bold whitespace-nowrap text-accent">
          Temora <span className="hidden text-xs font-normal text-muted sm:inline">テモラ</span>
        </Link>
        <nav aria-label="メニュー" className="-mr-2 flex items-center font-semibold sm:gap-1">
          {!room && billingVisible() && (
            <Link href="/pricing" className={link}>
              料金
            </Link>
          )}
          {!room && (
            <Link href="/#create" className={link}>
              会議を作る
            </Link>
          )}
          {isAuthenticated ? (
            <Link href="/me" className={link}>
              マイページ
            </Link>
          ) : (
            // 招待された人はログインせずに参加できるので、会議の画面ではログインを勧めない
            !room &&
            !isLoading && (
              <Link href="/me" className={link}>
                ログイン
              </Link>
            )
          )}
        </nav>
      </div>
    </header>
  );
}
