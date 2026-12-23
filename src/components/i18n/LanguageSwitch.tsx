"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { LOCALE_COOKIE, LOCALES, type Locale } from "@/lib/i18n/translate";
import { useT } from "./LocaleProvider";

/** A small language menu. Refreshes in place, so a booking being filled in is kept. */
export function LanguageSwitch({ className = "" }: { className?: string }) {
  const t = useT();
  const router = useRouter();
  const [busy, start] = useTransition();

  function change(locale: Locale) {
    const secure = window.location.protocol === "https:" ? "; secure" : "";
    document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax${secure}`;
    start(() => router.refresh());
  }

  return (
    <label className={`relative inline-flex min-h-11 items-center gap-1.5 text-sm font-medium ${className}`}>
      <span className="sr-only">Language / भाषा</span>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden className="h-4 w-4 shrink-0">
        <circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z" />
      </svg>
      <select value={t.locale} disabled={busy} onChange={(e) => change(e.target.value as Locale)}
        className="min-h-11 cursor-pointer appearance-none bg-transparent pr-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        {LOCALES.map((l) => <option key={l.code} value={l.code} lang={l.code} className="bg-surface text-foreground">{l.name}</option>)}
      </select>
    </label>
  );
}
