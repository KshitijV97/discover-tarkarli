import { formatDate, type ISODate } from "@/lib/dates";

/**
 * Languages for guests (pure). The English text in the code is the key, so anything without a translation
 * shows in English. Numbers are matched as "#": "6 rooms" and "4 rooms" share the key "# rooms", and are
 * put back in the same order.
 */
export const LOCALES = [
  { code: "en", name: "English" },
  { code: "mr", name: "मराठी" },
  { code: "hi", name: "हिन्दी" },
] as const;
export type Locale = (typeof LOCALES)[number]["code"];
export type Messages = Record<string, string>;

/** Remembers a language chosen with the switch. Not set until then. */
export const LOCALE_COOKIE = "lang";

export const isLocale = (v: unknown): v is Locale => LOCALES.some((l) => l.code === v);

/** The chosen language, else the first one we have from the visitor's own list, else English. */
export function pickLocale(chosen: string | null | undefined, acceptLanguage: string | null | undefined): Locale {
  if (isLocale(chosen)) return chosen;
  const wanted = (acceptLanguage ?? "").split(",").map((part, i) => {
    const [tag, ...params] = part.trim().toLowerCase().split(";");
    const q = Number(params.find((p) => p.trim().startsWith("q="))?.trim().slice(2) ?? 1);
    return { lang: tag.split("-")[0], q: Number.isFinite(q) ? q : 0, i };
  }).filter((w) => w.q > 0).sort((a, b) => b.q - a.q || a.i - b.i);
  return (wanted.find((w) => isLocale(w.lang))?.lang as Locale | undefined) ?? "en";
}

const NUMBER = /\d(?:[\d,.:]*\d)?/g;
export const toKey = (text: string) => text.replace(NUMBER, "#");

export interface Translate {
  /** `{name}` in the text is filled from `vars` after translating. */
  (text: string, vars?: Record<string, string>): string;
  /** "1 night", "3 nights". */
  count(n: number, one: string, many: string): string;
  /** "Tue, 10 Nov" in the reader's language. */
  date(d: ISODate, opts?: Intl.DateTimeFormatOptions): string;
  locale: Locale;
}

export function translator(locale: Locale, messages: Messages): Translate {
  const t = (text: string, vars: Record<string, string> = {}) => {
    let out = messages[text];
    if (out === undefined) {
      const numbers = text.match(NUMBER) ?? [];
      const found = numbers.length ? messages[toKey(text)] : undefined;
      let i = 0;
      out = found === undefined ? text : found.replace(/#/g, () => numbers[i++] ?? "");
    }
    return out.replace(/\{(\w+)\}/g, (all, k: string) => vars[k] ?? all);
  };
  return Object.assign(t, {
    locale,
    count: (n: number, one: string, many: string) => t(`${n} ${n === 1 ? one : many}`),
    date: (d: ISODate, opts?: Intl.DateTimeFormatOptions) => formatDate(d, opts, locale),
  });
}
