import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { mergeTheme, themeToCss } from "@/lib/theme";
import { getSettings, getThemeOverride } from "@/lib/server/settings-repo";
import { defaultSettings } from "@/lib/settings";
import { getSessionUser } from "@/lib/server/session";
import { Header } from "@/components/site/Header";
import { Footer } from "@/components/site/Footer";
import { MotionProvider } from "@/components/fx/MotionProvider";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import { messagesFor } from "@/lib/i18n/messages";
import { getLocale } from "@/lib/server/i18n";
import { rootMetadata } from "@/lib/seo";

// Fonts ship with the repo (npm packages, SIL OFL) and are served from our own origin: the build never
// calls Google Fonts, so a Google outage or an unexpected response can no longer fail a deploy.
// Latin subset, variable weight; the weight range covers every weight the design uses.
const fraunces = localFont({
  src: "../../node_modules/@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2",
  weight: "100 900", display: "swap", variable: "--font-fraunces",
});
const inter = localFont({
  src: "../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  weight: "100 900", display: "swap", variable: "--font-inter",
});
// Hindi and Marathi letters. Not preloaded, and limited to those letters, so English visitors never download it.
const devanagari = localFont({
  src: "../../node_modules/@fontsource-variable/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-wght-normal.woff2",
  weight: "100 900", display: "swap", variable: "--font-devanagari", preload: false, adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0900-097F, U+1CD0-1CF9, U+200C-200D, U+20A8, U+20B9, U+20F0, U+25CC, U+A830-A839, U+A8E0-A8FF" }],
});

export const metadata: Metadata = rootMetadata;

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0E6E8C" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [override, user, settings] = await Promise.all([
    getThemeOverride(),
    getSessionUser(),
    getSettings().catch(() => defaultSettings),
  ]);
  const theme = mergeTheme(override);
  const locale = getLocale();
  return (
    <html lang={`${locale}-IN`} className={`${fraunces.variable} ${inter.variable} ${devanagari.variable}`}>
      <head>
        {/* Design tokens → CSS variables (src/theme/theme.config.ts + settings.theme) */}
        <style dangerouslySetInnerHTML={{ __html: themeToCss(theme) }} />
        {theme.fonts.stylesheetUrl && (
          <>
            <link rel="preconnect" href="https://fonts.googleapis.com" />
            <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
            {/* eslint-disable-next-line @next/next/no-page-custom-font */}
            <link rel="stylesheet" href={theme.fonts.stylesheetUrl} />
          </>
        )}
      </head>
      <body className="flex min-h-dvh flex-col">
        <LocaleProvider locale={locale} messages={messagesFor(locale)}>
          <MotionProvider>
            <Header user={user} />
            <main className="flex-1">{children}</main>
            <Footer property={settings.property} />
          </MotionProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
