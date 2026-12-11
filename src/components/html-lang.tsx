"use client";

import { useEffect } from "react";

/**
 * Keeps `<html lang>` on the interface language (spec M66) after a language pick refreshes the
 * page in place. The root layout's `<html>` can't read the cookie itself (Cache Components): the
 * first paint gets it from the inline script next to this component.
 */
export function HtmlLang({ locale }: { locale: string }) {
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  return null;
}
