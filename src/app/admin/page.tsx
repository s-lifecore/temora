import type { Metadata } from "next";
import { DocumentPage } from "../document-page";
import { Admin } from "./admin";

export const metadata: Metadata = { title: "管理", robots: { index: false, follow: false } };

export default async function AdminPage() {
  // 見本は dev サーバーだけ。本番のビルドでは、この分岐ごと消える
  if (process.env.NODE_ENV === "development") {
    const { DevAdmin } = await import("./dev");
    return (
      <DocumentPage title="管理" wide>
        <DevAdmin />
      </DocumentPage>
    );
  }
  return (
    <DocumentPage title="管理" wide>
      <Admin />
    </DocumentPage>
  );
}
