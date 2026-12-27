// The words over a shelf: its title in the look's own big letters, and a line
// under it. A category's page opens the same way, under a way back to the
// whole shop. Its name is the merchant's and can be any length, so it stands
// as large as the title or, when it is long, as large as fits on two lines.

import { cn } from "../../helpers/utils";
import { MaterialIcon } from "../../helpers/primitives";
import { readsRtl } from "../../helpers/reading";
import { StoreLink } from "../../helpers/store-context";
import { categoryName } from "../t4/shell/category-name";
import { largestType } from "../t6/type-size";
import type { LookGrid } from "../types";
import { tell } from "./tell";

interface Letters {
  /** The title's size, `[--title:…]` on a phone and from `lg:`, and the room under it all. */
  box: string;
  /** Its weight, its colour and the room between two lines. */
  title: string;
  leading: number;
  /** How much wider the letters are than the measured ones: Arabic, Latin. */
  stretch: [arabic: number, latin: number];
  sub: string;
}

const ACROSS = "[--across:calc(100vw-2.5rem)] lg:[--across:min(80vw,72rem)]";

export function shelfTitles({ box, title, leading, stretch, sub }: Letters): Required<Pick<LookGrid, "Heading" | "CategoryHead">> {
  const letters = cn("font-bk-display text-[length:var(--title)]", title);
  return {
    Heading: ({ heading, subheading, locale }) => (
      <div className={cn(box, readsRtl(locale) ? "text-right" : "text-left")}>
        <h2 className={letters}>{heading}</h2>
        {subheading && <p className={sub}>{subheading}</p>}
      </div>
    ),
    CategoryHead: ({ ctx }) => {
      if (!ctx.category) return null;
      const locale = ctx.runtime.locale;
      const rtl = readsRtl(locale);
      const name = categoryName(ctx.category, locale);
      const fits = largestType(name, { wide: "var(--across)", high: `calc(var(--title) * ${2 * leading})`, leading, stretch: stretch[/\p{Script=Arabic}/u.test(name) ? 0 : 1] });
      return (
        <div data-category-head="" className={cn(box, ACROSS, rtl ? "text-right [direction:rtl]" : "text-left")}>
          <StoreLink href="/products" className="inline-flex min-h-11 items-center gap-2 text-base font-semibold lg:text-lg">
            <MaterialIcon name={rtl ? "arrow_forward" : "arrow_back"} className="text-xl" />
            {tell(locale, "كل المنتجات", "All products", "هەموو بەرهەمەکان")}
          </StoreLink>
          <h1 className={cn(letters, "text-balance")} style={{ fontSize: `clamp(1.75rem, ${fits}, var(--title))` }}>
            {name}
          </h1>
          {ctx.category.description && <p className={cn(sub, "max-w-[40rem] text-pretty")}>{ctx.category.description}</p>}
        </div>
      );
    },
  };
}
