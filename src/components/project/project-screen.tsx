import { notFound } from "next/navigation";
import { config } from "@/lib/config";
import { canvasRatio } from "@/lib/arrange";
import { sortByFileName } from "@/lib/layout";
import { presetsFor } from "@/lib/sessions/access";
import { storage, StorageError } from "@/lib/storage";
import { TopBar } from "@/components/project/top-bar";
import type { SessionTimes } from "@/components/project/session-bar";
import { LinkNotice } from "@/components/project/link-notice";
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

/**
 * The project screen of one project (spec §4), shared by `/projects/[name]` (local mode) and
 * `/s/[sessionId]` (hosted mode, the session's collage is the project named after its ID). An
 * unknown project is a 404. `session`: the session's times, in the hosted mode (M88).
 */
export async function ProjectScreen({ name, session }: { name: string; session?: SessionTimes }) {
  // Hosted mode: no name, a link notice, the built-in presets only, no presets.json (§5 Data, M85, M92, M93).
  const hosted = config.appMode === "hosted_single_session";
  const [presets, project] = await Promise.all([presetsFor(storage, config.appMode), readProject(name)]);
  const { photos, layout } = project;
  const ratio = canvasRatio(project.settings);
  const placed = layout ? photos.filter((p) => layout.frames[p.id]).map((p) => p.id) : [];
  // The source pane lists the library by file name, natural order (M26).
  const photoNames = sortByFileName(photos).map((p) => p.id);
  // Recomputed on every render: any settings, swap, crop or layout change refreshes the page (M44).
  const lowRes = layout ? lowResolution(layout.frames, photos, project.settings) : {};

  return (
    <ProjectStoreProvider key={name} project={name} maxPhotoMb={config.maxPhotoMb} settingsOpen={hosted}>
      <TopBar
        name={name}
        session={hosted ? session : undefined}
        size={project.settings}
        photosUsed={placed.length}
        hasLayout={layout !== null}
        sizeProblem={sizeProblem(project.settings, config.maxExportMp)}
        maxExportMp={config.maxExportMp}
        maxProjectMb={config.maxProjectMb}
      />
      {hosted ? <LinkNotice /> : null}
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
            hosted={hosted}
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
