import { Suspense } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import { connection } from "next/server";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { FooterInfo } from "@/components/footer-info";
import { NewProjectButton } from "@/components/home/new-project-button";
import { ProjectRow } from "@/components/home/project-row";
import { NEW_PROJECT_SETTINGS, SETTINGS_CHOICES } from "@/components/settings/choices";
import { StartPage } from "@/components/start/start-page";
import { config } from "@/lib/config";
import { storage } from "@/lib/storage";

/** The tab title in the interface language (M66); the root layout's is a static fallback. */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("App");
  return { title: t("title") };
}

/**
 * `/`: the home screen in the local mode, the start page in the hosted mode (M80, M81). The mode is
 * read per request, never at build time.
 */
export default function HomePage({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={null}>
      <HomeForMode searchParams={searchParams} />
    </Suspense>
  );
}

async function HomeForMode({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  await connection();
  if (config.appMode === "hosted_single_session") {
    // `/?deleted`: [Delete now] just deleted a session (M89).
    const deleted = (await searchParams).deleted !== undefined;
    return <StartPage sessionHours={config.sessionHours} deleted={deleted} />;
  }
  return <LocalHome />;
}

/** Home screen (spec §4): the projects on disk, most recently modified first (M1), or the empty state (M54). */
function LocalHome() {
  const t = useTranslations();
  const newProject = (
    <Suspense fallback={<NewProjectButton defaultValues={NEW_PROJECT_SETTINGS} choices={SETTINGS_CHOICES} />}>
      <NewProject />
    </Suspense>
  );

  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center justify-between border-b px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Image src="/logo.png" alt="" width={28} height={28} priority className="rounded-md" />
          <h1 className="text-base font-semibold">{t("App.title")}</h1>
        </div>
        {newProject}
      </header>
      <main className="flex flex-1 flex-col">
        <Suspense fallback={null}>
          <ProjectList newProject={newProject} />
        </Suspense>
      </main>
      <footer className="flex min-h-[25px] items-center justify-end gap-3 border-t bg-panel px-3 py-1 text-xs text-muted-foreground">
        <FooterInfo />
      </footer>
    </div>
  );
}

/** [+ New collage] with the shared presets, read fresh on every request (M9, M10). */
async function NewProject() {
  await connection();
  const presets = await storage.readPresets();
  return <NewProjectButton defaultValues={NEW_PROJECT_SETTINGS} choices={SETTINGS_CHOICES} presets={presets} />;
}

async function ProjectList({ newProject }: { newProject: React.ReactNode }) {
  await connection(); // the folder changes between requests: never prerender it
  const [projects, t] = await Promise.all([storage.listProjects(), getTranslations("Home")]);

  if (projects.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3">
        <p className="text-muted-foreground">{t("empty")}</p>
        {newProject}
      </div>
    );
  }

  return (
    <ul aria-label={t("projectsLabel")} className="flex flex-col">
      {projects.map((name) => (
        <ProjectRow key={name} name={name} />
      ))}
    </ul>
  );
}
