import type { LocaleCode } from "@scheniders/shared";

const CSS = "[data-store-root]{--bk-font-display:var(--bk-font-body)!important}";

/** The heavy title faces of these looks have no ە ێ ۆ ڕ ڵ, and a word with
 *  one letter from another face looks broken: in Kurdish the whole title is
 *  set in the body's face, which has them. */
export const KurdishLetters = ({ locale }: { locale: LocaleCode }) =>
  locale === "ku" ? (
    <style href="bk-t7-ku" precedence="bk-sections">
      {CSS}
    </style>
  ) : null;
