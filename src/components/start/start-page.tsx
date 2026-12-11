import Image from "next/image";
import { useTranslations } from "next-intl";
import { FooterInfo } from "@/components/footer-info";
import { StartButton } from "./start-button";

/**
 * Start page of the hosted mode (spec §4 Start page, M81): the app's name, one line on what it does,
 * the deletion notice and [Start a collage]. Showing it creates nothing.
 */
export function StartPage({ sessionHours }: { sessionHours: number }) {
  const t = useTranslations();
  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center border-b px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Image src="/logo.png" alt="" width={28} height={28} priority className="rounded-md" />
          <h1 className="text-base font-semibold">{t("App.title")}</h1>
        </div>
      </header>
      <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 text-center">
        <div className="flex max-w-md flex-col gap-2">
          <p className="text-lg text-pretty">{t("Start.tagline")}</p>
          <p className="text-muted-foreground text-pretty">{t("Start.deletedAfter", { hours: sessionHours })}</p>
        </div>
        <StartButton />
      </main>
      <footer className="flex min-h-[25px] items-center justify-end gap-3 border-t bg-panel px-3 py-1 text-xs text-muted-foreground">
        <FooterInfo />
      </footer>
    </div>
  );
}
