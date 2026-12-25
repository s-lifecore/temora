import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OPERATOR } from "@/lib/site";
import { ContactLink, DocumentPage } from "../document-page";

export const metadata: Metadata = {
  title: "特定商取引法に基づく表記（下書き）",
  robots: { index: false, follow: false },
};

const ON_REQUEST = "請求があったら遅滞なく開示します。お問い合わせページから連絡してください。";

const ROWS: [string, React.ReactNode][] = [
  ["販売業者", `${OPERATOR}（氏名は、${ON_REQUEST}）`],
  ["所在地・電話番号", ON_REQUEST],
  ["連絡先", <ContactLink key="c" />],
  ["販売価格", "申し込みの画面に、消費税を含む総額で表示します。"],
  ["価格のほかにかかる費用", "サイトを見るための通信料は、利用者の負担です。"],
  ["支払い方法", "【未定】クレジットカード（Stripe）"],
  ["支払いの時期", "【未定】申し込みのときに支払いが確定します。"],
  ["提供の時期", "【未定】支払いの完了後、すぐに使えます。"],
  ["返品・キャンセル", "【未定】サービスの性質上、支払い後の返金はできません。不具合で使えなかった場合は返金します。"],
  ["動作環境", "Chrome、Safari、Edge、Firefox の最新版"],
];

export default function TokushohoDraftPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <DocumentPage title="特定商取引法に基づく表記" lead="下書きです。有料の機能を始めるまで、本番では表示されません。">
      <dl className="card divide-y divide-line text-sm">
        {ROWS.map(([label, value]) => (
          <div key={label} className="py-3 first:pt-0 last:pb-0">
            <dt className="font-semibold">{label}</dt>
            <dd className="mt-1 leading-relaxed text-muted">{value}</dd>
          </div>
        ))}
      </dl>
    </DocumentPage>
  );
}
