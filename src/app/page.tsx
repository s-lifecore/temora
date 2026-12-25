import type { Metadata } from "next";
import { OPEN_GRAPH, SITE_DESCRIPTION, SITE_TITLE } from "@/lib/site";
import { About } from "./about";
import { Home } from "./home";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: { ...OPEN_GRAPH, url: "/", title: SITE_TITLE, description: SITE_DESCRIPTION },
};

export default function Page() {
  return (
    <Home>
      <About />
    </Home>
  );
}
