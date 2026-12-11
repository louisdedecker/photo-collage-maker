"use client";

import { useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { chooseLocale } from "@/app/actions/locale";
import { LOCALES, type Locale } from "@/i18n/locale";

/**
 * Language dropdown in every screen's footer (spec M66): each language named in its own language.
 * Picking one saves the cookie and refreshes the page in place, so the work on screen stays.
 */
export function LanguageSelect() {
  const t = useTranslations("Footer");
  const locale = useLocale();
  const [pending, startTransition] = useTransition();
  const items = LOCALES.map((value) => ({ value, label: t(`languages.${value}`) }));

  return (
    <Select<Locale>
      items={items}
      value={locale as Locale}
      onValueChange={(value) => {
        if (value && value !== locale) startTransition(() => chooseLocale(value));
      }}
    >
      <SelectTrigger
        size="sm"
        aria-label={t("language")}
        data-testid="language-select"
        disabled={pending}
        className="h-5! gap-1 rounded-sm border-0 px-1 py-0 text-xs text-muted-foreground hover:text-foreground"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="w-auto min-w-(--anchor-width)">
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value} lang={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
