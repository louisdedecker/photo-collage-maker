import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { config } from "@/lib/config";
import { canvasRatio } from "@/lib/arrange";
import { sortByFileName } from "@/lib/layout";
import { storage, StorageError } from "@/lib/storage";
import { TopBar } from "@/components/project/top-bar";
import { LeftPane } from "@/components/project/left-pane";
import { WorkArea } from "@/components/project/work-area";
import { StatusBar } from "@/components/project/status-bar";
import { FooterInfo } from "@/components/footer-info";
import { DuplicateDialog } from "@/components/project/duplicate-dialog";
import { ArrangeDialog } from "@/components/project/arrange-dialog";
import { RemoveDialog } from "@/components/project/remove-dialog";
import { RatioDialog } from "@/components/project/ratio-dialog";
import { lowResolution } from "@/lib/size/resolution";
import { sizeProblem } from "@/lib/size";
import { collageTiles } from "@/components/project/tiles";
import { ProjectStoreProvider } from "@/components/project/project-store-provider";
import { LibraryDrag } from "@/components/project/library-drag";
import { SETTINGS_CHOICES } from "@/components/settings/choices";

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
  // The source pane lists the library by file name, natural order (M26).
  const photoNames = sortByFileName(photos).map((p) => p.id);
  // Recomputed on every render: any settings, swap, crop or layout change refreshes the page (M44).
  const lowRes = layout ? lowResolution(layout.frames, photos, project.settings) : {};

  return (
    <ProjectStoreProvider key={name} project={name} maxPhotoMb={config.maxPhotoMb}>
      <TopBar
        name={name}
        size={project.settings}
        photosUsed={placed.length}
        hasLayout={layout !== null}
        sizeProblem={sizeProblem(project.settings, config.maxExportMp)}
        maxExportMp={config.maxExportMp}
        maxProjectMb={config.maxProjectMb}
      />
      <LibraryDrag photos={photoNames} placed={placed}>
        <div className="flex min-h-0 flex-1">
          <LeftPane
            settings={{ ...project.settings, name }}
            choices={SETTINGS_CHOICES}
            presets={presets}
            photos={photoNames}
            placed={placed}
            lowResolution={lowRes}
            maxPhotos={config.maxPhotos}
          />
          <WorkArea
            empty={photos.length === 0}
            ratio={ratio}
            tiles={layout ? collageTiles(layout, photos, ratio, lowRes) : null}
            library={photoNames}
          />
        </div>
      </LibraryDrag>
      <StatusBar lastExport={project.lastExport} end={<FooterInfo />} />
      <DuplicateDialog />
      <ArrangeDialog photos={photoNames} placed={placed} />
      <RemoveDialog />
      <RatioDialog />
    </ProjectStoreProvider>
  );
}

/** The project's settings, photos, layout and last export; an unknown project is a 404. */
async function readProject(name: string) {
  try {
    const [settings, photos, layout, lastExport] = await Promise.all([
      storage.readSettings(name),
      storage.readPhotos(name),
      storage.readLayout(name),
      storage.lastExport(name),
    ]);
    return { settings, photos, layout, lastExport };
  } catch (error) {
    if (error instanceof StorageError && error.kind === "not-found") notFound();
    throw error;
  }
}
