import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { billingEnabled, billingVisible } from "@/lib/billing";
import { pageMetadata } from "@/lib/site";
import { Configurator } from "./configurator";

export const metadata: Metadata = billingEnabled()
  ? pageMetadata("/pricing", "料金", "Temora（テモラ）の料金です。標準のままなら無料で使えます。")
  : { title: "料金の試作", robots: { index: false, follow: false } };

export default function PricingPage() {
  if (!billingVisible()) notFound();
  return <Configurator />;
}
