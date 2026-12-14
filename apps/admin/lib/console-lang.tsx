"use client";

import { createContext, useCallback, useContext, useSyncExternalStore, type ReactNode } from "react";

/*
 * The console's words in two languages, for the pages that offer Arabic.
 *
 * The console is written in English. A page that offers Arabic (Merchants,
 * 14 Dec 2026) wraps itself in <ConsoleLangProvider>; every part inside it,
 * shared parts too (toolbar groups, load-error lines), reads the language from
 * there and writes each line with t("English", "عربي"). Outside a provider the
 * language is English, so every other page and every test reads as before.
 *
 * The page stays left to right in both languages (no dir attribute, as in the
 * merchant app); Arabic lines carry lang="ar" from the page's wrapper.
 */

export type ConsoleLang = "en" | "ar";

const LangContext = createContext<ConsoleLang>("en");

/** The language the part is drawn in: English outside a page that offers Arabic. */
export function useConsoleLang(): ConsoleLang {
  return useContext(LangContext);
}

export type Translate = (en: string, ar: string) => string;

/** t("Refresh", "حدّث"): the line in the page's language. */
export function useT(): Translate {
  const lang = useConsoleLang();
  return useCallback((en: string, ar: string) => (lang === "ar" ? ar : en), [lang]);
}

export function ConsoleLangProvider({ lang, children }: { lang: ConsoleLang; children: ReactNode }) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}

/*
 * The language a person picked for the Merchants page, kept in this browser.
 * Arabic until they pick English. Read after the first paint (the server has
 * no localStorage), so a person who picked English sees Arabic for a moment.
 */
export const MERCHANTS_LANG_KEY = "adminMerchantsLang";
const listeners = new Set<() => void>();

function readSaved(): ConsoleLang {
  try {
    return window.localStorage.getItem(MERCHANTS_LANG_KEY) === "en" ? "en" : "ar";
  } catch {
    // A browser that refuses storage keeps the default.
    return "ar";
  }
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** The Merchants page's language and the way to change it. */
export function useMerchantsLang(): [ConsoleLang, (lang: ConsoleLang) => void] {
  const lang = useSyncExternalStore(subscribe, readSaved, () => "ar" as const);
  const setLang = useCallback((next: ConsoleLang) => {
    try {
      window.localStorage.setItem(MERCHANTS_LANG_KEY, next);
    } catch {
      // Storage refused: the page stays in Arabic, the default.
    }
    for (const listener of listeners) listener();
  }, []);
  return [lang, setLang];
}
