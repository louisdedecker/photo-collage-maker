import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { LegalPage } from "@/components/start/legal-page";
import { config } from "@/lib/config";
import { contactPieces } from "@/lib/contact";

/** The tab title in the interface language (M66); the root layout's is a static fallback. */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Legal");
  return { title: t("title") };
}

/**
 * `/legal` (spec §4 Legal page, M97): the legal notice and privacy page, in the hosted mode only.
 * In the local mode: not found (`src/proxy.ts` makes it a real 404).
 */
export default function Legal() {
  return (
    <Suspense fallback={null}>
      <LegalForMode />
    </Suspense>
  );
}

async function LegalForMode() {
  await connection(); // the mode and the address are read per request, never at build time
  if (config.appMode !== "hosted_single_session") notFound();
  return <LegalPage sessionHours={config.sessionHours} contact={contactPieces(config.contactEmail)} />;
}
