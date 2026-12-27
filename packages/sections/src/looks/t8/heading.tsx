// The big words over a shelf, and the same words over a category's own page.
// A long name comes out smaller, so the products still start on the first
// screen.

import type { CSSProperties } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { readsRtl } from "../../helpers/reading";
import { cn } from "../../helpers/utils";
import { categoryName } from "../t4/shell/category-name";
import type { LookGrid } from "../types";
import { titleLeading, titleType, type Stretch } from "./title";

interface Face {
  box: string;
  /** Sets the look's own size with `min(…,var(--phone))` and `min(…,var(--wide))`. */
  title: string;
  line: string;
  stretch: Stretch;
}

interface Words {
  as: "h1" | "h2";
  title: string;
  line: string;
  locale: LocaleCode;
}

export function bigWords(face: Face): Pick<LookGrid, "Heading" | "CategoryHead"> {
  const Big = ({ as: Title, title, line, locale }: Words) => (
    <div className={cn(face.box, readsRtl(locale) ? "text-right" : "text-left")}>
      {title && (
        <Title
          className={cn("text-balance font-bk-display leading-[var(--leading)]", face.title)}
          style={{
            "--leading": titleLeading(title, 1.22),
            "--phone": titleType(title, { wide: "(100vw - 2.75rem)", high: "9.5rem", leading: 1.22 }, face.stretch),
            "--wide": titleType(title, { wide: "min(90vw,84rem)", high: "10rem", leading: 1.22 }, face.stretch),
          } as CSSProperties}
        >
          {title}
        </Title>
      )}
      {line && <p className={cn("text-bk-ink-soft", face.line)}>{line}</p>}
    </div>
  );
  return {
    Heading: ({ heading, subheading, locale }) => <Big as="h2" title={heading} line={subheading} locale={locale} />,
    CategoryHead: ({ ctx }) =>
      ctx.category ? (
        <Big as="h1" title={categoryName(ctx.category, ctx.runtime.locale)} line={ctx.category.description ?? ""} locale={ctx.runtime.locale} />
      ) : null,
  };
}
