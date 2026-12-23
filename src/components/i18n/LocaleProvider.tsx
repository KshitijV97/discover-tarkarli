"use client";

import { createContext, useContext, useMemo } from "react";
import { translator, type Locale, type Messages } from "@/lib/i18n/translate";

const LocaleContext = createContext(translator("en", {}));

/** Gives client components the language the server picked, with only that language's text. */
export function LocaleProvider({ locale, messages, children }: { locale: Locale; messages: Messages; children: React.ReactNode }) {
  const t = useMemo(() => translator(locale, messages), [locale, messages]);
  return <LocaleContext.Provider value={t}>{children}</LocaleContext.Provider>;
}

export const useT = () => useContext(LocaleContext);
