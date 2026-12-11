import Link from "next/link";
import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button";
import { HostedShell } from "./hosted-shell";

/**
 * Gone page of the hosted mode (spec §4 Gone page, M90): one message for a session that is expired,
 * deleted, unknown or malformed, and [Start a new collage] back to the start page. Served with a 404
 * (`src/proxy.ts`).
 */
export function GonePage({ sessionHours }: { sessionHours: number }) {
  const t = useTranslations("Gone");
  return (
    <HostedShell>
      <p className="max-w-md text-lg text-pretty">{t("message", { hours: sessionHours })}</p>
      <Link href="/" className={buttonVariants({ size: "lg", className: "px-4" })}>
        {t("startNew")}
      </Link>
    </HostedShell>
  );
}
