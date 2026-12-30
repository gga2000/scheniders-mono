"use client";

// Who the store speaks to (@scheniders/shared/voice). The shared parts print
// the app's own Arabic through these, so a shop for women says it to a woman
// without a word of it written twice. In every other shop a line stays as it
// is written.

import { createContext, useContext, type ReactNode } from "react";
import { resolveI18n, type I18nString, type LocaleCode } from "@scheniders/shared";
import { speaker, type Voice } from "@scheniders/shared/voice";

const VoiceContext = createContext(speaker(undefined));

export function VoiceProvider({ voice, children }: { voice: Voice; children: ReactNode }) {
  return <VoiceContext value={speaker(voice)}>{children}</VoiceContext>;
}

/** Says one of the app's own lines. Never a merchant's words, nor a message
 *  the shopper sends in their own name. */
export const useVoice = (): ((line: string) => string) => useContext(VoiceContext);

/** The same where a part is drawn on the server. `fill`: what stands in the
 *  line's `{name}` places (a product, a person), put in once the line is said. */
export function Said({ children, fill }: { children: string; fill?: Readonly<Record<string, string>> }) {
  return useVoice()(children).replace(/\{(\w+)\}/g, (token, name: string) => fill?.[name] ?? token);
}

/** The same for a line of the app's word tables, in the shopper's language. */
export function useSay(locale: LocaleCode): (words: I18nString) => string {
  const voice = useVoice();
  return (words) => voice(resolveI18n(words, locale));
}
