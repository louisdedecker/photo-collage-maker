import { useTranslations } from "next-intl";
import { LinkIcon } from "lucide-react";

/** Hosted mode, under the top bar (spec M85): the session's address is the key to its photos. */
export function LinkNotice() {
  const t = useTranslations("Project");
  return (
    <p data-testid="link-notice" className="flex items-center gap-2 border-b bg-panel px-3 py-1.5 text-sm text-muted-foreground">
      <LinkIcon aria-hidden className="size-4 shrink-0" />
      {t("linkNotice")}
    </p>
  );
}
