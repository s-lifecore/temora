import Link from "next/link";
import { billingVisible } from "@/lib/billing";
import { OPERATOR } from "@/lib/operator";

const LINKS: [string, string][] = [
  ["/", "トップ"],
  ["/terms", "利用規約"],
  ["/privacy", "プライバシーポリシー"],
  ...(billingVisible() ? ([["/tokushoho", "特定商取引法に基づく表記"]] as [string, string][]) : []),
  ["/contact", "お問い合わせ"],
];

export function SiteFooter() {
  return (
    <footer className="mt-12 border-t border-line pt-5 text-center text-xs text-muted">
      <nav aria-label="サイトの情報" className="flex flex-wrap justify-center gap-x-4 gap-y-2">
        {LINKS.map(([href, label]) => (
          <Link key={href} href={href} className="hover:underline">
            {label}
          </Link>
        ))}
      </nav>
      <p className="mt-3">© 2026 {OPERATOR}</p>
    </footer>
  );
}
