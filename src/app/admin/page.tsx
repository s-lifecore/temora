import type { Metadata } from "next";
import { DocumentPage } from "../document-page";
import { Admin } from "./admin";

export const metadata: Metadata = { title: "管理", robots: { index: false, follow: false } };

export default function AdminPage() {
  return (
    <DocumentPage title="管理">
      <Admin />
    </DocumentPage>
  );
}
