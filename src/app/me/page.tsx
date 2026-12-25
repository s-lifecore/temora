import type { Metadata } from "next";
import { DocumentPage } from "../document-page";
import { MyPage } from "./my-page";

export const metadata: Metadata = { title: "マイページ", robots: { index: false, follow: false } };

export default function Page() {
  return (
    <DocumentPage title="マイページ" wide>
      <MyPage />
    </DocumentPage>
  );
}
