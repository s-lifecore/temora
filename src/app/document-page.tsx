import Link from "next/link";
import { SiteFooter } from "./site-footer";
import { ThemeDecor } from "./theme-decor";

export function DocumentPage({
  title,
  lead,
  updated,
  wide,
  children,
}: {
  title: string;
  lead?: string;
  updated?: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div data-design="simple" className="min-h-screen">
      {!wide && <ThemeDecor design="simple" />}
      <main className={`mx-auto max-w-xl px-4 py-10 ${wide ? "md:max-w-4xl lg:max-w-6xl lg:px-6" : ""}`}>
        <header className="mb-6">
          <Link href="/" className="text-sm font-semibold text-accent">
            Temora
          </Link>
          <h1 className="mt-1 text-2xl leading-snug font-bold">{title}</h1>
          {lead && <p className="mt-3 text-sm leading-relaxed text-muted">{lead}</p>}
          {updated && <p className="hint mt-2">制定日：{updated}</p>}
        </header>
        {children}
        <SiteFooter />
      </main>
    </div>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-6 space-y-2 text-sm leading-relaxed">
      <h2 className="text-base font-bold">{title}</h2>
      {children}
    </section>
  );
}

export function List({ items }: { items: React.ReactNode[] }) {
  return (
    <ul className="list-disc space-y-1 pl-5">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}

export function ContactLink() {
  return (
    <Link href="/contact" className="text-accent underline">
      お問い合わせページ
    </Link>
  );
}
