import { Suspense } from "react";
import { config } from "@/lib/config";
import { storage } from "@/lib/storage";
import { TopBar } from "@/components/project/top-bar";
import { LeftPane } from "@/components/project/left-pane";
import { WorkArea } from "@/components/project/work-area";
import { StatusBar } from "@/components/project/status-bar";
import { NEW_PROJECT_SETTINGS, SETTINGS_CHOICES } from "@/components/settings/choices";

/** Project screen (spec §4). Placeholder content; wired up from Task 12 on. */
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
  const presets = await storage.readPresets();

  return (
    <>
      <TopBar name={name} />
      <div className="flex min-h-0 flex-1">
        {/* Settings: placeholder values until Task 22 reads settings.json. */}
        <LeftPane settings={{ ...NEW_PROJECT_SETTINGS, name }} choices={SETTINGS_CHOICES} presets={presets} maxPhotos={config.maxPhotos} />
        <WorkArea />
      </div>
      <StatusBar />
    </>
  );
}
