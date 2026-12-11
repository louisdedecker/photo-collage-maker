import { useFormatter, useTranslations } from "next-intl";
import { ContactLink } from "@/components/contact-link";
import type { ContactPieces } from "@/lib/contact";
import { BackLink } from "./back-link";
import { HostedShell } from "./hosted-shell";

/** The sections of the legal page, in the notice's order (§4 Legal page, M97). */
const SECTIONS = [
  "whoRuns",
  "demo",
  "photos",
  "deleted",
  "link",
  "backups",
  "reports",
  "liability",
  "privacy",
  "rights",
  "law",
] as const;

/** "Last updated": change it with the texts in `messages/*.json` `Legal`. */
const UPDATED = new Date(Date.UTC(2026, 11, 11));
/** How long the server logs are kept (days), in the privacy section. */
const LOG_DAYS = 30;

/**
 * Legal page of the hosted mode (spec §4 Legal page, M97): "Legal notice and privacy", the texts of
 * M97, the deletion delay from `SESSION_HOURS`, the contact address put together in the browser (M98).
 * `contact` null (no `CONTACT_EMAIL`): the lines that need it, and the report section, are left out.
 */
export function LegalPage({ sessionHours, contact }: { sessionHours: number; contact: ContactPieces | null }) {
  const t = useTranslations("Legal");
  const format = useFormatter();
  const hours = { hours: sessionHours };
  const b = (chunks: React.ReactNode) => <strong className="font-medium text-foreground">{chunks}</strong>;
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
    photos: (
      <>
        <p>{t("photos.body")}</p>
        <p>{t("photos.yours")}</p>
      </>
    ),
    deleted: <p>{t("deleted.body", hours)}</p>,
    link: <p>{t("link.body")}</p>,
    backups: <p>{t("backups.body")}</p>,
    reports: withContact("reports.body"),
    liability: <p>{t("liability.body")}</p>,
    privacy: (
      <>
        <ul className="flex list-disc flex-col gap-1.5 pl-5">
          <li>{t.rich("privacy.photos", { ...hours, b })}</li>
          <li>{t.rich("privacy.logs", { days: LOG_DAYS, b })}</li>
          <li>{t.rich("privacy.analytics", { b })}</li>
          <li>{t.rich("privacy.cookie", { b })}</li>
        </ul>
        <p>{t("privacy.hosting")}</p>
      </>
    ),
    rights: (
      <>
        {withContact("rights.request")}
        <p>
          {t.rich("rights.complaint", {
            dpa: (chunks) => (
              <a
                href={`https://www.${String(chunks)}`}
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-2 hover:text-foreground"
              >
                {chunks}
              </a>
            ),
          })}
        </p>
      </>
    ),
    law: <p>{t("law.body")}</p>,
  };

  return (
    <HostedShell centred={false}>
      <article className="flex w-full max-w-2xl flex-col gap-6 text-pretty">
        <BackLink label={t("back")} />
        <div className="flex flex-col gap-1">
          <h2 className="text-xl font-semibold">{t("title")}</h2>
          <p className="text-xs text-muted-foreground">
            {t("updated", { date: format.dateTime(UPDATED, { dateStyle: "long", timeZone: "UTC" }) })}
          </p>
        </div>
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
