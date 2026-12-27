"use client";

import { createContext, useCallback, useContext, useSyncExternalStore, type ReactNode } from "react";
import { keepAmounts } from "./format";
import { LANG_COOKIE, langFrom } from "./lang-cookie";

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

/** The line in one of the two languages, an amount in the Arabic one the right way round. */
export function inLang(lang: ConsoleLang, en: string, ar: string): string {
  return lang === "ar" ? keepAmounts(ar) : en;
}

/** t("Refresh", "حدّث"): the line in the page's language. */
export function useT(): Translate {
  const lang = useConsoleLang();
  return useCallback((en: string, ar: string) => inLang(lang, en, ar), [lang]);
}

export function ConsoleLangProvider({ lang, children }: { lang: ConsoleLang; children: ReactNode }) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}

/*
 * The language a person picked for the console's frame and its bilingual
 * pages, kept in this browser. Arabic until they pick English. The choice is
 * kept in a cookie too: the server has no localStorage, and a person who
 * picked English would see the Arabic menu for a moment on every load.
 */
export const MERCHANTS_LANG_KEY = "adminMerchantsLang";
const YEAR_S = 365 * 24 * 60 * 60;

const FirstLangContext = createContext<ConsoleLang>("ar");

/** The language the server drew the page in (the root layout reads the cookie), so the browser's first draw is the same. */
export function FirstLangProvider({ lang, children }: { lang: ConsoleLang; children: ReactNode }) {
  return <FirstLangContext.Provider value={lang}>{children}</FirstLangContext.Provider>;
}

/** Tells the server the kept language, for a choice made before the cookie was. */
export function keepLangCookie(): void {
  document.cookie = `${LANG_COOKIE}=${readSaved()}; path=/; max-age=${YEAR_S}; samesite=lax`;
}

const listeners = new Set<() => void>();

function readSaved(): ConsoleLang {
  try {
    return langFrom(window.localStorage.getItem(MERCHANTS_LANG_KEY));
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

/** The language of the frame and the bilingual pages, and the way to change it. */
export function useMerchantsLang(): [ConsoleLang, (lang: ConsoleLang) => void] {
  const first = useContext(FirstLangContext);
  const lang = useSyncExternalStore(subscribe, readSaved, () => first);
  const setLang = useCallback((next: ConsoleLang) => {
    try {
      window.localStorage.setItem(MERCHANTS_LANG_KEY, next);
    } catch {
      // Storage refused: the page stays in Arabic, the default.
    }
    keepLangCookie();
    for (const listener of listeners) listener();
  }, []);
  return [lang, setLang];
}
