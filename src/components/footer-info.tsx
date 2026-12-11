import { useTranslations } from "next-intl";
import { APP_VERSION } from "@/lib/version";

/**
 * Right end of every screen's footer (home footer bar, project status bar): the app version
 * "v0.1.42" (spec M67) in Geist Mono. A server component: client footers get it as a slot.
 */
export function FooterInfo() {
  const t = useTranslations("Footer");
  return (
    <span data-testid="app-version" className="font-mono tabular-nums">
      {t("version", { version: APP_VERSION })}
    </span>
  );
}
