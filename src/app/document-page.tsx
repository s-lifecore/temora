import Link from "next/link";
import { Children, isValidElement } from "react";
import { SiteFooter } from "./site-footer";
import { ThemeDecor } from "./theme-decor";

export function DocumentPage({
  title,
  lead,
  updated,
  wide,
  toc,
  children,
}: {
  title: string;
  lead?: string;
  updated?: string;
  wide?: boolean;
  toc?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div data-design="simple" className="min-h-screen">
      {!wide && <ThemeDecor design="simple" />}
      <main
        className={`mx-auto max-w-xl px-4 py-10 lg:px-6 ${wide ? "md:max-w-4xl lg:max-w-6xl" : "md:max-w-2xl lg:max-w-5xl lg:py-14"}`}
      >
        <div className={wide ? "" : "lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start lg:gap-14"}>
          <header
            className={`mb-6 ${wide ? "" : "lg:sticky lg:top-10 lg:max-h-[calc(100vh-5rem)] lg:overflow-y-auto"}`}
          >
            <Link href="/" className="text-sm font-semibold text-accent">
              Temora
            </Link>
            <h1 className={`mt-1 text-2xl leading-snug font-bold ${wide ? "" : "lg:text-[1.65rem] lg:leading-snug"}`}>
              {title}
            </h1>
            {lead && <p className="mt-3 text-sm leading-relaxed text-muted">{lead}</p>}
            {updated && <p className="hint mt-2">制定日：{updated}</p>}
            {toc && <TableOfContents>{children}</TableOfContents>}
          </header>
          <div className="min-w-0">{children}</div>
        </div>
        <SiteFooter />
      </main>
    </div>
  );
}

// 目次は、直下に並んだ Section の見出しから作る
function TableOfContents({ children }: { children: React.ReactNode }) {
  const titles = Children.toArray(children).flatMap((c) =>
    isValidElement<{ title: string }>(c) && c.type === Section ? [c.props.title] : [],
  );
  return (
    <nav aria-label="目次" className="mt-5 rounded-xl border border-line bg-card p-4 text-sm">
      <p className="font-bold">目次</p>
      <ol className="mt-1.5">
        {titles.map((title) => (
          <li key={title}>
            <a href={`#${title}`} className="block py-1 text-muted hover:text-accent hover:underline">
              {title}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section
      id={title}
      className="mb-6 scroll-mt-6 space-y-2 text-sm leading-relaxed lg:mb-10 lg:text-base lg:leading-loose"
    >
      <h2 className="text-base font-bold lg:text-lg">{title}</h2>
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
