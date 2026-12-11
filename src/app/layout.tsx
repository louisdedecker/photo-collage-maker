import { Suspense } from "react";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import { Toaster } from "@/components/ui/sonner";
import { HtmlLang } from "@/components/html-lang";
import { AnalyticsScript } from "@/components/analytics-script";
import { umamiScript } from "@/lib/analytics";
import { config } from "@/lib/config";
import { DEFAULT_LOCALE } from "@/i18n/locale";
import en from "../../messages/en.json";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Static: the language is per request, and `/_not-found` must prerender. The screens set their own
// translated title (`generateMetadata` in each page).
export const metadata: Metadata = { title: en.App.title };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // `lang` is set before paint by LocaleRoot's script (spec M66): suppressHydrationWarning.
    <html
      lang={DEFAULT_LOCALE}
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Suspense fallback={null}>
          <LocaleRoot>{children}</LocaleRoot>
        </Suspense>
        {/* One-time messages, e.g. the export toast (M50); above the status bar and the zoom controls. */}
        <Toaster position="bottom-right" offset={{ bottom: 88, right: 12 }} />
      </body>
    </html>
  );
}

/**
 * The interface language comes from the request (cookie, else Accept-Language; M66), so every
 * translated screen renders behind the Suspense boundary above. The Umami tracker (M99) is added
 * here too, so its settings are read per request, never baked in at build.
 */
async function LocaleRoot({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  return (
    <NextIntlClientProvider>
      <script dangerouslySetInnerHTML={{ __html: `document.documentElement.lang=${JSON.stringify(locale)}` }} />
      <HtmlLang locale={locale} />
      <AnalyticsScript script={umamiScript(config)} />
      {children}
    </NextIntlClientProvider>
  );
}
