import type { LocaleCode } from "@scheniders/shared";
import { readingTextClass } from "../../helpers/reading";
import { cn } from "../../helpers/utils";

/** Half the names in these shops are Arabic and Latin in one («لابتوب HP
 *  Victus 15»), and such a line runs both ways: `truncate` takes the brand out
 *  of its middle, and the «…» of a line clamp still eats the first Latin
 *  letters. So a long name simply ends after the last whole word that fits in
 *  its lines (`--lines`, else one). A browser without `lh` clamps as usual. */
export const NAME_CSS = `.t8-name{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:var(--lines,1);overflow:hidden}
@supports (max-height:1lh){.t8-name{display:block;max-height:calc(var(--lines,1)*1lh)}}
`;

/** A name where there is little room. It reads in its own direction and stands
 *  on the page's side. */
export function Name({ children, locale, className }: { children: string; locale: LocaleCode; className?: string }) {
  return (
    <>
      <style href="bk-t8-name" precedence="bk-sections">{NAME_CSS}</style>
      <span dir="auto" className={cn("t8-name", readingTextClass(locale), className)}>
        {children}
      </span>
    </>
  );
}
