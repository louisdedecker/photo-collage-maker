import { useFormatter, useTranslations } from "next-intl";
import { DPI_MAX, DPI_MIN, MAX_SIDE_PX, type SizeProblem } from "@/lib/size";

/**
 * The message for a size or DPI over the limits (M68, M69), for the settings form and the
 * unavailable [Export]. No client-only hooks: works in server and client components.
 */
export function useSizeProblemMessage(maxExportMp: number): (problem: SizeProblem) => string {
  const t = useTranslations("Settings");
  const format = useFormatter();
  return (problem) => {
    if (problem.rule === "dpi") return t("dpiRange", { min: DPI_MIN, max: DPI_MAX });
    const pixels = { width: format.number(problem.width), height: format.number(problem.height) };
    if (problem.rule === "side") return t("tooBigSide", { ...pixels, max: format.number(MAX_SIDE_PX) });
    return t("tooBig", {
      ...pixels,
      megapixels: format.number(problem.megapixels, { maximumFractionDigits: 1 }),
      max: format.number(maxExportMp),
    });
  };
}
