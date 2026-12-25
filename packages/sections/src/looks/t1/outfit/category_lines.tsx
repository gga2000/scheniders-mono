// =====================================================================
// Section — category_lines
// =====================================================================
// The shop's departments as big light words, one per line, each with one
// photo plate at its end; the plates touch, so they stack into a column.
// A department shows only while it has something in it, with its real
// count. No department, no section.
// =====================================================================

import Image from "next/image";
import type { CSSProperties } from "react";
import { z } from "zod";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { isOptimizableImageHost } from "../../../helpers/image";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { buildDrawerCategories } from "../../../site_header.drawer-data";
import { OutfitStyle } from "./skin";

const schema = z.object({
  /** Most departments shown, in the store's own order. */
  limit: z.number().int().min(1).max(6),
  show_count: z.boolean(),
});

type Props = z.infer<typeof schema>;

function CategoryLinesRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const rows = buildDrawerCategories(ctx.categories, ctx.products, ctx.category_product_ids).slice(0, props.limit);
  if (rows.length === 0) return null;
  // One size for every line, set by the longest name.
  const longest = Math.max(9, ...rows.map((c) => c.label.length));
  return (
    <section style={{ "--len": longest } as CSSProperties} className={cn("pt-bk-section", readsRtl(ctx.runtime.locale) && "[direction:rtl]")}>
      <OutfitStyle />
      {rows.map((c) => (
        <StoreLink key={c.id} href={c.href} data-category-line={c.id} className="t1o-line">
          <span className="t1o-line-name font-bk-display">
            <span>{c.label}</span>
            {props.show_count && <small className="font-bk-body tabular-nums">{c.count}</small>}
          </span>
          <span className="t1o-line-photo">
            {c.image && (
              <Image
                src={c.image}
                alt=""
                fill
                sizes="(min-width: 1024px) 18vw, 120px"
                unoptimized={!isOptimizableImageHost(c.image)}
                className="object-cover"
              />
            )}
          </span>
        </StoreLink>
      ))}
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "category_lines",
  category: "products",
  name: { en: "Departments in big words", ar: "الأقسام بكلمات كبيرة" },
  description: {
    en: "Every department on its own line in very large type, with one photo and its real count.",
    ar: "كل قسم بسطر وحده وبخط كبير، ويّاه صورة وعدد القطع الحقيقي.",
  },
  thumbnail: "/sections/category_lines.svg",
  valid_on: ["home", "category", "search"],
  schema,
  defaultProps: { limit: 6, show_count: true },
  render: CategoryLinesRender,
};

registerSection(definition);
export default definition;
