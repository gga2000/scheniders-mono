// The big words over a shelf, one size and one colour per look: over all the
// products, and on a category's own page, where the way back to all of them
// stands above its name.

import { resolveI18n } from "@scheniders/shared";
import { MaterialIcon } from "../../helpers/primitives";
import { readingTextClass, readsRtl } from "../../helpers/reading";
import { StoreLink } from "../../helpers/store-context";
import { cn, PRESSABLE } from "../../helpers/utils";
import { categoryName } from "../t4/shell/category-name";
import type { LookGrid } from "../types";

const ALL = { ar: "كل المنتجات", en: "All products", ku: "هەموو بەرهەمەکان" };

interface ShelfWords {
  /** The words stand in the middle, not on the reading side. */
  centred?: boolean;
  box: string;
  title: string;
  line: string;
}

export function shelfWords({ centred = false, box, title, line }: ShelfWords): Required<Pick<LookGrid, "Heading" | "CategoryHead">> {
  return {
    Heading: ({ heading, subheading, locale }) => (
      <div className={cn(box, centred ? "text-center" : readingTextClass(locale))}>
        <h2 className={title}>{heading}</h2>
        {subheading && <p className={line}>{subheading}</p>}
      </div>
    ),
    CategoryHead: ({ ctx: { category, runtime } }) => {
      if (!category) return null;
      const rtl = readsRtl(runtime.locale);
      return (
        <div className={cn(box, centred ? "text-center" : readingTextClass(runtime.locale), rtl && "[direction:rtl]")}>
          <StoreLink href="/products" className={cn("inline-flex min-h-11 items-center gap-2 text-[.95rem] font-semibold lg:text-lg", PRESSABLE)}>
            <MaterialIcon name={rtl ? "arrow_forward" : "arrow_back"} className="text-xl" />
            {resolveI18n(ALL, runtime.locale)}
          </StoreLink>
          <h1 className={title}>{categoryName(category, runtime.locale)}</h1>
          {category.description && <p className={cn(line, "mx-auto max-w-[46ch] text-pretty", !centred && (rtl ? "mr-0" : "ml-0"))}>{category.description}</p>}
        </div>
      );
    },
  };
}
