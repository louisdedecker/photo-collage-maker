import { Suspense } from "react";
import { notFound } from "next/navigation";
import { config } from "@/lib/config";
import { storage, StorageError } from "@/lib/storage";
import { TopBar } from "@/components/project/top-bar";
import { LeftPane } from "@/components/project/left-pane";
import { WorkArea } from "@/components/project/work-area";
import { StatusBar } from "@/components/project/status-bar";
import { DuplicateDialog } from "@/components/project/duplicate-dialog";
import { ProjectStoreProvider } from "@/components/project/project-store-provider";
import { NEW_PROJECT_SETTINGS, SETTINGS_CHOICES } from "@/components/settings/choices";

/** Project screen (spec §4). Wired up from Task 12 on: import, photo grid and counter, duplicate questions; the rest is still placeholder content. */
export default function ProjectPage({ params }: PageProps<"/projects/[name]">) {
  return (
    <div className="flex h-dvh flex-col">
      <Suspense fallback={null}>
        <ProjectScreen params={params} />
      </Suspense>
    </div>
  );
}

async function ProjectScreen({ params }: { params: PageProps<"/projects/[name]">["params"] }) {
  const name = decodeURIComponent((await params).name);
  const [presets, photos] = await Promise.all([storage.readPresets(), readPhotos(name)]);

  return (
    <ProjectStoreProvider key={name} project={name}>
      <TopBar name={name} />
      <div className="flex min-h-0 flex-1">
        {/* Settings: placeholder values until Task 22 reads settings.json. */}
        <LeftPane
          settings={{ ...NEW_PROJECT_SETTINGS, name }}
          choices={SETTINGS_CHOICES}
          presets={presets}
          photos={photos.map((p) => p.id)}
          maxPhotos={config.maxPhotos}
        />
        <WorkArea empty={photos.length === 0} />
      </div>
      <StatusBar />
      <DuplicateDialog />
    </ProjectStoreProvider>
  );
}

/** The project's photos; an unknown project is a 404. */
async function readPhotos(name: string) {
  try {
    return await storage.readPhotos(name);
  } catch (error) {
    if (error instanceof StorageError && error.kind === "not-found") notFound();
    throw error;
  }
}
