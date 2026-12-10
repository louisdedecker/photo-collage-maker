import { Suspense } from "react";
import { connection } from "next/server";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { NewProjectButton } from "@/components/home/new-project-button";
import { ProjectRow } from "@/components/home/project-row";
import { NEW_PROJECT_SETTINGS, SETTINGS_CHOICES } from "@/components/settings/choices";
import { storage } from "@/lib/storage";

/** Home screen (spec §4): the projects on disk, most recently modified first (M1), or the empty state (M54). */
export default function HomePage() {
  const t = useTranslations();
  const newProject = <NewProjectButton defaultValues={NEW_PROJECT_SETTINGS} choices={SETTINGS_CHOICES} />;

  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center justify-between border-b px-4 py-2.5">
        <h1 className="text-base font-semibold">{t("App.title")}</h1>
        {newProject}
      </header>
      <main className="flex flex-1 flex-col">
        <Suspense fallback={null}>
          <ProjectList newProject={newProject} />
        </Suspense>
      </main>
    </div>
  );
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
