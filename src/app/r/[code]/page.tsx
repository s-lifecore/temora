import type { Metadata } from "next";
import { Suspense } from "react";
import { OPEN_GRAPH } from "@/lib/site";
import { Room } from "./room";

const INVITE_TITLE = "Temora の会議に招待されています";
const INVITE_DESCRIPTION = "案と「譲れない条件」を出して、みんなでテーマを決めます。ログインなしで参加できます。";

// 会議の画面には利用者の案が載るので、検索エンジンに載せない。
// 招待リンクの共有カードにも、会議の題名や案は出さない（リンクを貼った先の全員に見えるため）
export const metadata: Metadata = {
  title: "会議",
  description: INVITE_DESCRIPTION,
  robots: { index: false, follow: false },
  openGraph: { ...OPEN_GRAPH, title: INVITE_TITLE, description: INVITE_DESCRIPTION },
  twitter: { card: "summary_large_image", title: INVITE_TITLE, description: INVITE_DESCRIPTION },
};

export default function Page({ params }: PageProps<"/r/[code]">) {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-3xl px-4 py-10 text-sm text-muted lg:max-w-6xl lg:px-6">読み込み中…</main>
      }
    >
      <RoomLoader params={params} />
    </Suspense>
  );
}

async function RoomLoader({ params }: { params: PageProps<"/r/[code]">["params"] }) {
  const { code } = await params;
  return <Room code={code.toUpperCase()} />;
}
