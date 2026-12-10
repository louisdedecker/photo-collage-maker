import { Suspense } from "react";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { NewProjectButton } from "@/components/home/new-project-button";
import { ProjectRow } from "@/components/home/project-row";

/** Home screen (spec §4). Placeholder list; real projects come from storage in Task 8. */
export default function HomePage({ searchParams }: PageProps<"/">) {
  const t = useTranslations();
  const fallbackName = t("Placeholder.projects.summer");

  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center justify-between border-b px-4 py-2.5">
        <h1 className="text-base font-semibold">{t("App.title")}</h1>
        <NewProjectButton fallbackName={fallbackName} />
      </header>
      <main className="flex flex-1 flex-col">
        <Suspense fallback={null}>
          <ProjectList searchParams={searchParams} fallbackName={fallbackName} />
        </Suspense>
      </main>
    </div>
  );
}

async function ProjectList({
  searchParams,
  fallbackName,
}: {
  searchParams: PageProps<"/">["searchParams"];
  fallbackName: string;
}) {
  const [{ empty }, t] = await Promise.all([searchParams, getTranslations()]);
  // Placeholder: `?empty` shows the empty state until projects are read from disk.
  const projects =
    empty === undefined
      ? [
          t("Placeholder.projects.summer"),
          t("Placeholder.projects.grandma"),
          t("Placeholder.projects.italy"),
        ]
      : [];

  if (projects.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3">
        <p className="text-muted-foreground">{t("Home.empty")}</p>
        <NewProjectButton fallbackName={fallbackName} />
      </div>
    );
  }

  return (
    <ul aria-label={t("Home.projectsLabel")} className="flex flex-col">
      {projects.map((name) => (
        <ProjectRow key={name} name={name} />
      ))}
    </ul>
  );
}
