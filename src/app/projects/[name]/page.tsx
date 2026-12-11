import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ProjectScreen } from "@/components/project/project-screen";
import { config } from "@/lib/config";

/** The tab title in the interface language (M66); the root layout's is a static fallback. */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("App");
  return { title: t("title") };
}

/**
 * Project screen (spec §4). Wired up from Task 12 on: import, photo grid and counter, duplicate
 * questions, Rearrange and the collage (Task 14), the Settings section (Task 22), the export
 * (Task 25), library and collage (Task 28). In the hosted mode: not found (M91; `src/proxy.ts` makes it
 * a real 404).
 */
export default function ProjectPage({ params }: PageProps<"/projects/[name]">) {
  return (
    <div className="flex h-dvh flex-col">
      <Suspense fallback={null}>
        <Project params={params} />
      </Suspense>
    </div>
  );
}

async function Project({ params }: { params: PageProps<"/projects/[name]">["params"] }) {
  const { name } = await params;
  await connection(); // the mode is read per request, never at build time
  if (config.appMode === "hosted_single_session") notFound();
  return <ProjectScreen name={decodeURIComponent(name)} />;
}
