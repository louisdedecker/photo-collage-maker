"use client";

import { useRef, useState, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { FolderOpenIcon, ImagePlusIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { filesFromDrop, filesFromInput, type PickedFile } from "@/lib/import/drop";
import { useProjectStore } from "./project-store-provider";

/** What the file picker offers (M18); the folder picker takes everything, the server skips the rest. */
const ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif";

/** Makes a file input pick a whole folder; not in React's types, so passed as a plain attribute. */
const FOLDER_PICKER = { webkitdirectory: "" } as Record<string, string>;

const hasFiles = (event: DragEvent) => event.dataTransfer.types.includes("Files");

/**
 * Drop zone for photos and folders (M15, M16, M17): drop files or folders on it, click it to pick
 * photos, or "Choose a folder" to pick a folder. `big`: the work area's zone of an empty project.
 */
export function DropZone({ big = false }: { big?: boolean }) {
  const t = useTranslations("Project");
  const router = useRouter();
  const importFiles = useProjectStore((s) => s.importFiles);
  // Busy while an import runs or a duplicate question (M23) is open.
  const busy = useProjectStore((s) => s.importing !== null || s.duplicates.length > 0);
  const [over, setOver] = useState(false);
  const filesInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);

  async function run(files: PickedFile[]) {
    const result = await importFiles(files);
    if (result?.ok && result.imported.length > 0) router.refresh();
  }

  function handleDragOver(event: DragEvent) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = busy ? "none" : "copy";
    setOver(true);
  }

  function handleDrop(event: DragEvent) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    setOver(false);
    if (busy) return;
    // Read the drop now: the browser empties it once this handler returns.
    void filesFromDrop(event.dataTransfer).then(run);
  }

  function handlePicked(input: HTMLInputElement) {
    const files = filesFromInput(input.files ?? []);
    input.value = "";
    void run(files);
  }

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={() => setOver(false)}
      onDrop={handleDrop}
      data-over={over || undefined}
      className={cn(
        "flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-input bg-background text-center text-muted-foreground transition-colors motion-reduce:transition-none data-[over]:border-interaction data-[over]:bg-interaction/5",
        big ? "h-full max-h-[480px] w-full max-w-3xl p-8 text-sm" : "px-3 py-4 text-xs",
      )}
    >
      <button
        type="button"
        disabled={busy}
        onClick={() => filesInput.current?.click()}
        className="flex w-full flex-col items-center gap-1.5 rounded-md py-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <ImagePlusIcon aria-hidden className={big ? "size-8" : "size-5"} />
        <span className={cn("font-medium text-foreground", big && "text-base")}>{big ? t("bigDropZone") : t("dropZone")}</span>
        <span>{t("choosePhotos")}</span>
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => folderInput.current?.click()}
        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 underline-offset-2 outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <FolderOpenIcon aria-hidden className="size-3.5" />
        {t("chooseFolder")}
      </button>
      <input
        ref={filesInput}
        type="file"
        multiple
        accept={ACCEPT}
        hidden
        data-testid={big ? "big-files-input" : "files-input"}
        onChange={(e) => handlePicked(e.currentTarget)}
      />
      <input
        ref={folderInput}
        type="file"
        {...FOLDER_PICKER}
        hidden
        data-testid={big ? "big-folder-input" : "folder-input"}
        onChange={(e) => handlePicked(e.currentTarget)}
      />
    </div>
  );
}
