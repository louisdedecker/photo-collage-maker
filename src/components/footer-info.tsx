import Link from "next/link";
import { useTranslations } from "next-intl";
import { config } from "@/lib/config";
import { contactPieces } from "@/lib/contact";
import { APP_VERSION } from "@/lib/version";
import { ContactLink } from "./contact-link";
import { LanguageSelect } from "./language-select";

/**
 * Right end of every screen's footer (home footer bar, project status bar): in the hosted mode the
 * "Legal" link (spec M97) and the contact address (M98, left out when `CONTACT_EMAIL` is empty), then
 * the app version "v0.1.42" (M67) in Geist Mono and the language dropdown (M66). A server
 * component: client footers get it as a slot. Rendered per request (the mode is read at run time).
 */
export function FooterInfo() {
  const t = useTranslations("Footer");
  const hosted = config.appMode === "hosted_single_session";
  const contact = hosted ? contactPieces(config.contactEmail) : null;
  return (
    <span className="flex items-center gap-3">
      {hosted ? (
        <span className="flex items-center gap-1.5">
          <Link href="/legal" className="underline-offset-2 hover:text-foreground hover:underline">
            {t("legal")}
          </Link>
          {contact ? (
            <>
              <span aria-hidden>·</span>
              <ContactLink pieces={contact} className="underline-offset-2 hover:text-foreground hover:underline" />
            </>
          ) : null}
        </span>
      ) : null}
      <span data-testid="app-version" className="font-mono tabular-nums">
        {t("version", { version: APP_VERSION })}
      </span>
      <LanguageSelect />
    </span>
  );
}
