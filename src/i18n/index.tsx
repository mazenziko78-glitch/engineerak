"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { en, type MessageKey } from "./en";
import { ar } from "./ar";

export type Locale = "en" | "ar";
type Vars = Record<string, string | number>;

const dictionaries: Record<Locale, Record<MessageKey, string>> = { en, ar };
const STORAGE_KEY = "ek-locale";

interface I18nContext {
  locale: Locale;
  dir: "ltr" | "rtl";
  setLocale: (l: Locale) => void;
  /** Translate a key; {name} placeholders are replaced from `vars`. */
  t: (key: MessageKey, vars?: Vars) => string;
}

const Ctx = createContext<I18nContext | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  // English is the default. The inline script in layout.tsx has already set <html lang dir> before paint.
  const [locale, setLocaleState] = useState<Locale>("en");

  useEffect(() => {
    if (document.documentElement.lang === "ar") setLocaleState("ar");
  }, []);

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    const el = document.documentElement;
    el.lang = l;
    el.dir = l === "ar" ? "rtl" : "ltr";
    try {
      localStorage.setItem(STORAGE_KEY, l);
    } catch {
      /* storage can be blocked (private mode); the choice then lasts for this visit only */
    }
  }, []);

  const value = useMemo<I18nContext>(
    () => ({
      locale,
      dir: locale === "ar" ? "rtl" : "ltr",
      setLocale,
      t: (key, vars) => {
        let s = dictionaries[locale][key];
        if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
        return s;
      },
    }),
    [locale, setLocale],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18nContext {
  const v = useContext(Ctx);
  if (!v) throw new Error("useI18n must be used inside <I18nProvider>");
  return v;
}
export type { MessageKey };
