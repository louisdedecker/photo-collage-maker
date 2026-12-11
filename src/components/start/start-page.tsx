import { useTranslations } from "next-intl";
import { HostedShell } from "./hosted-shell";
import { StartButton } from "./start-button";

/**
 * Start page of the hosted mode (spec §4 Start page, M81): the app's name, one line on what it does,
 * the deletion notice and [Start a collage]. Showing it creates nothing.
 */
export function StartPage({ sessionHours }: { sessionHours: number }) {
  const t = useTranslations("Start");
  return (
    <HostedShell>
      <div className="flex max-w-md flex-col gap-2">
        <p className="text-lg text-pretty">{t("tagline")}</p>
        <p className="text-muted-foreground text-pretty">{t("deletedAfter", { hours: sessionHours })}</p>
      </div>
      <StartButton />
    </HostedShell>
  );
}
