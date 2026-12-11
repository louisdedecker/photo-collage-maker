import { useTranslations } from "next-intl";
import { ContactLink } from "@/components/contact-link";
import type { ContactPieces } from "@/lib/contact";
import { BackLink } from "./back-link";
import { HostedShell } from "./hosted-shell";

/** The sections of the legal page, in the spec's order (§4 Legal page, M97). */
const SECTIONS = ["whoRuns", "demo", "photos", "deleted", "link", "backups", "liability", "privacy", "reports", "law"] as const;

/**
 * Legal page of the hosted mode (spec §4 Legal page, M97): "Legal notice and privacy", the texts of
 * M97, the deletion delay from `SESSION_HOURS`, the contact address put together in the browser (M98).
 * `contact` null (no `CONTACT_EMAIL`): the contact lines, and the report section that needs them, are
 * left out.
 */
export function LegalPage({ sessionHours, contact }: { sessionHours: number; contact: ContactPieces | null }) {
  const t = useTranslations("Legal");
  const hours = { hours: sessionHours };
  const withContact = (key: Parameters<typeof t.rich>[0]) =>
    contact ? <p>{t.rich(key, { contact: () => <ContactLink pieces={contact} /> })}</p> : null;

  const bodies: Record<(typeof SECTIONS)[number], React.ReactNode> = {
    whoRuns: (
      <>
        <p>{t("whoRuns.body")}</p>
        {withContact("whoRuns.contact")}
      </>
    ),
    demo: <p>{t("demo.body")}</p>,
    photos: <p>{t("photos.body")}</p>,
    deleted: <p>{t("deleted.body", hours)}</p>,
    link: <p>{t("link.body")}</p>,
    backups: <p>{t("backups.body")}</p>,
    liability: <p>{t("liability.body")}</p>,
    privacy: (
      <>
        <p>{t("privacy.stored", hours)}</p>
        <p>{t("privacy.analytics")}</p>
        <p>{t("privacy.cookie")}</p>
        {withContact("privacy.contact")}
      </>
    ),
    reports: withContact("reports.body"),
    law: <p>{t("law.body")}</p>,
  };

  return (
    <HostedShell centred={false}>
      <article className="flex w-full max-w-2xl flex-col gap-6 text-pretty">
        <BackLink label={t("back")} />
        <h2 className="text-xl font-semibold">{t("title")}</h2>
        {SECTIONS.filter((section) => bodies[section] !== null).map((section) => (
          <section key={section} aria-labelledby={`legal-${section}`} className="flex flex-col gap-1.5">
            <h3 id={`legal-${section}`} className="font-semibold">
              {section === "deleted" ? t("deleted.heading", hours) : t(`${section}.heading`)}
            </h3>
            <div className="flex flex-col gap-2 text-muted-foreground">{bodies[section]}</div>
          </section>
        ))}
      </article>
    </HostedShell>
  );
}
