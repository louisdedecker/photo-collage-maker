import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ProjectScreen } from "@/components/project/project-screen";

/** The tab title in the interface language (M66); the root layout's is a static fallback. */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("App");
  return { title: t("title") };
}

/**
 * Project screen (spec §4). Wired up from Task 12 on: import, photo grid and counter, duplicate
 * questions, Rearrange and the collage (Task 14), the Settings section (Task 22), the export
 * (Task 25), library and collage (Task 28).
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
  return <ProjectScreen name={decodeURIComponent((await params).name)} />;
}
