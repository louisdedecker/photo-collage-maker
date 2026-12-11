import { useTranslations } from "next-intl";
import { CheckIcon } from "lucide-react";
import { HostedShell } from "./hosted-shell";
import { StartButton } from "./start-button";

/**
 * Start page of the hosted mode (spec §4 Start page, M81): the app's name, one line on what it does,
 * the deletion notice and [Start a collage]. Showing it creates nothing. `deleted`: opened by
 * [Delete now], says "Your collage and photos were deleted." (M89).
 */
export function StartPage({ sessionHours, deleted = false }: { sessionHours: number; deleted?: boolean }) {
  const t = useTranslations("Start");
  return (
    <HostedShell>
      {deleted ? (
        <p role="status" className="flex items-center gap-2 rounded-md border bg-panel px-3 py-2 text-sm">
          <CheckIcon aria-hidden className="size-4 shrink-0" />
          {t("deleted")}
        </p>
      ) : null}
      <div className="flex max-w-md flex-col gap-2">
        <p className="text-lg text-pretty">{t("tagline")}</p>
        <p className="text-muted-foreground text-pretty">{t("deletedAfter", { hours: sessionHours })}</p>
      </div>
      <StartButton />
    </HostedShell>
  );
}
