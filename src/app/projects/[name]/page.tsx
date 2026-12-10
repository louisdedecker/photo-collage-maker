import { Suspense } from "react";
import { notFound } from "next/navigation";
import { config } from "@/lib/config";
import { canvasRatio } from "@/lib/arrange";
import { imageBox, type Layout, type Photo } from "@/lib/layout";
import { storage, StorageError } from "@/lib/storage";
import { TopBar } from "@/components/project/top-bar";
import { LeftPane } from "@/components/project/left-pane";
import { WorkArea } from "@/components/project/work-area";
import { StatusBar } from "@/components/project/status-bar";
import { DuplicateDialog } from "@/components/project/duplicate-dialog";
import { ArrangeDialog } from "@/components/project/arrange-dialog";
import { RemoveDialog } from "@/components/project/remove-dialog";
import type { Tile } from "@/components/project/collage";
import { ProjectStoreProvider } from "@/components/project/project-store-provider";
import { NEW_PROJECT_SETTINGS, SETTINGS_CHOICES } from "@/components/settings/choices";

/**
 * Project screen (spec §4). Wired up from Task 12 on: import, photo grid and counter, duplicate
 * questions, Rearrange and the collage (Task 14); the rest is still placeholder content.
 */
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
  const [presets, project] = await Promise.all([storage.readPresets(), readProject(name)]);
  const { photos, layout } = project;
  const ratio = canvasRatio(project.settings);
  const placed = layout ? photos.filter((p) => layout.frames[p.id]).map((p) => p.id) : [];
  const photoNames = photos.map((p) => p.id);

  return (
    <ProjectStoreProvider key={name} project={name}>
      <TopBar name={name} hasPhotos={photos.length > 0} hasLayout={layout !== null} />
      <div className="flex min-h-0 flex-1">
        {/* Settings: placeholder values until Task 22 reads settings.json. */}
        <LeftPane
          settings={{ ...NEW_PROJECT_SETTINGS, name }}
          choices={SETTINGS_CHOICES}
          presets={presets}
          photos={photoNames}
          placed={placed}
          maxPhotos={config.maxPhotos}
        />
        <WorkArea empty={photos.length === 0} ratio={ratio} tiles={layout ? tiles(layout, photos, ratio) : null} />
      </div>
      <StatusBar />
      <DuplicateDialog />
      <ArrangeDialog photos={photoNames} hasLayout={layout !== null} />
      <RemoveDialog />
    </ProjectStoreProvider>
  );
}

/** The project's settings, photos and layout; an unknown project is a 404. */
async function readProject(name: string) {
  try {
    const [settings, photos, layout] = await Promise.all([
      storage.readSettings(name),
      storage.readPhotos(name),
      storage.readLayout(name),
    ]);
    return { settings, photos, layout };
  } catch (error) {
    if (error instanceof StorageError && error.kind === "not-found") notFound();
    throw error;
  }
}

/**
 * What the collage draws (M42): each placed photo's frame and where its thumbnail sits in it,
 * computed here so the client doesn't bundle the layout engine.
 */
function tiles(layout: Layout, photos: readonly Photo[], ratio: number): Tile[] {
  return photos.flatMap((photo) => {
    const frame = layout.frames[photo.id];
    if (!frame) return [];
    const { x, y, w, h } = frame;
    return [{ id: photo.id, x, y, w, h, image: imageBox(photo, frame, ratio) }];
  });
}
