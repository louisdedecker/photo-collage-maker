import { getRequestConfig } from "next-intl/server";

// English only for now (spec M53). No locale routing: one fixed locale.
export const locale = "en";

export default getRequestConfig(async () => ({
  locale,
  messages: (await import(`../../messages/${locale}.json`)).default,
}));
