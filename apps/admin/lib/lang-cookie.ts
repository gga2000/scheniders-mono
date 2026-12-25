import type { ConsoleLang } from "./console-lang";

/*
 * The kept language as the server reads it. Apart from lib/console-lang.tsx,
 * which runs in the browser: the root layout cannot call into that file.
 */
export const LANG_COOKIE = "adminLang";

/** The language a kept value asks for: Arabic, the default, for anything but "en". */
export function langFrom(value: string | null | undefined): ConsoleLang {
  return value === "en" ? "en" : "ar";
}
