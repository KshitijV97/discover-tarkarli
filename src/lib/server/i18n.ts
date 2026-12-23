import "server-only";
import { cookies, headers } from "next/headers";
import { messagesFor } from "@/lib/i18n/messages";
import { LOCALE_COOKIE, pickLocale, translator, type Locale } from "@/lib/i18n/translate";

/** The language for this request: the visitor's choice, else their browser's or phone's, else English. */
export const getLocale = (): Locale => pickLocale(cookies().get(LOCALE_COOKIE)?.value, headers().get("accept-language"));

/** Translates in server components. Client components use `useT()`. */
export function getT() {
  const locale = getLocale();
  return translator(locale, messagesFor(locale));
}
