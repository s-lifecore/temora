import { pageMetadata } from "@/lib/site";
import { DocumentPage } from "../document-page";
import { ContactForm } from "./form";

export const metadata = pageMetadata(
  "/contact",
  "お問い合わせ",
  "Temora（テモラ）への質問、不具合の報告、要望、個人情報に関する請求を受け付けています。",
);

export default function ContactPage() {
  return (
    <DocumentPage
      title="お問い合わせ"
      lead="質問、不具合の報告、要望などを受け付けています。返信まで数日かかることがあります。"
    >
      <ContactForm />
    </DocumentPage>
  );
}
