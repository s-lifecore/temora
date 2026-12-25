import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { billingEnabled, billingVisible } from "@/lib/billing";
import { TOKUSHOHO_ROWS } from "@/lib/legal";
import { pageMetadata } from "@/lib/site";
import { ContactLink, DocumentPage } from "../document-page";

const TITLE = "特定商取引法に基づく表記";

export const metadata: Metadata = billingEnabled()
  ? pageMetadata(
      "/tokushoho",
      TITLE,
      "Temora（テモラ）の有料の機能について、販売者・支払い・返金の条件を示しています。",
    )
  : { title: `${TITLE}（下書き）`, robots: { index: false, follow: false } };

export default function TokushohoPage() {
  if (!billingVisible()) notFound();
  return (
    <DocumentPage
      title={TITLE}
      lead={billingEnabled() ? undefined : "下書きです。有料の機能を始めるまで、本番では表示されません。"}
    >
      <dl className="card divide-y divide-line text-sm">
        {TOKUSHOHO_ROWS.map(([label, value]) => (
          <Row key={label} label={label}>
            {value}
          </Row>
        ))}
        <Row label="連絡先">
          <ContactLink />
        </Row>
      </dl>
    </DocumentPage>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="py-3 first:pt-0 last:pb-0">
      <dt className="font-semibold">{label}</dt>
      <dd className="mt-1 leading-relaxed text-muted">{children}</dd>
    </div>
  );
}
