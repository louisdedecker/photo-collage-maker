import { useTranslations } from "next-intl";

/** Status bar: "Saved" and the last export (spec M46, M51). Placeholder. */
export function StatusBar() {
  const t = useTranslations("Project");

  return (
    <footer role="status" className="border-t bg-[#fafafa] px-3 py-1 text-xs text-muted-foreground">
      {t("saved")}
    </footer>
  );
}
