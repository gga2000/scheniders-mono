import type { LocaleCode } from "@scheniders/shared";

const CSS = "[data-store-root]{--bk-font-display:var(--bk-font-body)!important}";
/** A face with one weight is drawn heavy; the body's face has to be told. */
const HEAVY = "[data-store-root] .font-bk-display{font-weight:700!important}";

/** The heavy title faces of these looks have no ە ێ ۆ ڕ ڵ, and a word with
 *  one letter from another face looks broken: in Kurdish the whole title is
 *  set in the body's face, which has them. */
export const KurdishLetters = ({ locale, heavy = false }: { locale: LocaleCode; heavy?: boolean }) =>
  locale === "ku" ? (
    <style href="bk-t7-ku" precedence="bk-sections">
      {heavy ? CSS + HEAVY : CSS}
    </style>
  ) : null;
