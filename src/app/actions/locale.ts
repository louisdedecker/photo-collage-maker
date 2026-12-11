"use server";

/** Server action for the language dropdown in the footer (spec M66). */
import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { isLocale, LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE } from "@/i18n/locale";

/** Remembers the picked language in the `locale` cookie (§5 Data) and refreshes the page in place. */
export async function chooseLocale(locale: string): Promise<void> {
  if (!isLocale(locale)) throw new TypeError("locale must be en, fr or nl");
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: LOCALE_COOKIE_MAX_AGE, sameSite: "lax" });
  refresh();
}
