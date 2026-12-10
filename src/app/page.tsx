import { useTranslations } from "next-intl";

export default function HomePage() {
  const t = useTranslations("App");
  return (
    <main className="flex flex-1 items-center justify-center">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
    </main>
  );
}
