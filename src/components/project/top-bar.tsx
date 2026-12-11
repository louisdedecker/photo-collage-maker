import Link from "next/link";
import Image from "next/image";
import { useFormatter, useTranslations } from "next-intl";
import { ArrowLeftIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import type { SizeProblem } from "@/lib/size";
import type { Settings } from "@/lib/storage";
import { useSizeProblemMessage } from "@/components/settings/use-size-problem-message";
import { ExportButton } from "./export-button";
import { RearrangeButton } from "./rearrange-button";
import { SessionBar, type SessionTimes } from "./session-bar";
import { UndoRearrangeButton } from "./undo-rearrange-button";

type TopBarProps = {
  name: string;
  /**
   * Hosted mode: the session's times. No "← Projects" and no name; the time left and [Delete now]
   * come after the size summary (M88, M89, M93); the session ID is never shown.
   */
  session?: SessionTimes;
  /** The export size for the summary "64×48 cm · 300 dpi" (S3). */
  size: Pick<Settings, "width" | "height" | "unit" | "dpi">;
  /** Photos in the collage, ending the summary "· 12 photos used" (S4). */
  photosUsed: number;
  /** Rearrange and Export are unavailable while the collage is empty (M31, M52). */
  hasLayout: boolean;
  /** A size or DPI over the limits (M68, M69): Export is unavailable, with the message as its tooltip. */
  sizeProblem: SizeProblem | null;
  maxExportMp: number;
  /** The project storage limit in MB, for the "project full" message of a refused export (M76). */
  maxProjectMb: number;
};

/** Project top bar (spec §4 Project screen): back, name, size, [Undo rearrange], [Rearrange], [Export]. */
export function TopBar({ name, session, size, photosUsed, hasLayout, sizeProblem, maxExportMp, maxProjectMb }: TopBarProps) {
  const t = useTranslations();
  const format = useFormatter();
  const problemMessage = useSizeProblemMessage(maxExportMp);

  return (
    <header className="flex items-center gap-3 border-b px-3 py-2">
      <Image src="/logo.png" alt="" width={24} height={24} priority className="shrink-0 rounded-md" />
      {session ? null : (
        <>
          <Link href="/" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            <ArrowLeftIcon aria-hidden />
            {t("Project.backToProjects")}
          </Link>
          <h1 className="min-w-0 truncate text-base font-semibold">{name}</h1>
        </>
      )}
      {/* Numbers in mono so they line up (S2); updated by the page refresh after each settings or collage change. */}
      <span data-testid="size-summary" className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
        {t("Project.sizeSummary", {
          width: format.number(size.width),
          height: format.number(size.height),
          unit: t(`Settings.units.${size.unit}`),
          dpi: format.number(size.dpi),
          photos: photosUsed,
        })}
      </span>
      {session ? (
        <div className="ml-4 flex items-center gap-3">
          <SessionBar times={session} />
        </div>
      ) : null}
      <div className="ml-auto flex items-center gap-2">
        <UndoRearrangeButton />
        <RearrangeButton disabled={!hasLayout} />
        <ExportButton
          disabled={!hasLayout || sizeProblem !== null}
          reason={sizeProblem ? problemMessage(sizeProblem) : undefined}
          maxProjectMb={maxProjectMb}
        />
      </div>
    </header>
  );
}
