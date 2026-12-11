import Image from "next/image";
import { useTranslations } from "next-intl";
import { FooterInfo } from "@/components/footer-info";

/**
 * The frame of the hosted mode's simple pages (spec §4 Start page, Gone page, Legal page): the app's
 * name on top, the content (centred, or as a column of text with `centred={false}`), the footer below.
 */
export function HostedShell({ children, centred = true }: { children: React.ReactNode; centred?: boolean }) {
  const t = useTranslations("App");
  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center border-b px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Image src="/logo.png" alt="" width={28} height={28} priority className="rounded-md" />
          <h1 className="text-base font-semibold">{t("title")}</h1>
        </div>
      </header>
      {centred ? (
        <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 text-center">{children}</main>
      ) : (
        <main className="flex flex-1 flex-col items-center px-4 py-8">{children}</main>
      )}
      <footer className="flex min-h-[25px] items-center justify-end gap-3 border-t bg-panel px-3 py-1 text-xs text-muted-foreground">
        <FooterInfo />
      </footer>
    </div>
  );
}
