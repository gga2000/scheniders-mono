// =====================================================================
// Section — category_lines
// =====================================================================
// The shop's departments side by side, touching: a photo, and under it the
// department's own name set as wide as its tile, on a flat colour. A
// department shows only while it has something in it, with its real count.
// No department, no section.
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
import { shopDepartments } from "../../../site_header.drawer-data";
import { isCutOut } from "../cutout";
import { Fit, posterLines } from "../../../helpers/fit";
import { secondPhoto } from "../photos";
import { OutfitStyle } from "./skin";

const schema = z.object({
  /** Most departments shown, in the store's own order. */
  limit: z.number().int().min(1).max(6),
  show_count: z.boolean(),
});

type Props = z.infer<typeof schema>;

/** Letters in one line of a tile's name, and how many lines it may take. */
const LINE = 8;
const LINES = 2;

function CategoryLinesRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const rows = shopDepartments(ctx, props.limit);
  if (rows.length === 0) return null;
  // The department's own picture, else one of its products: the second, since
  // the first usually opens the grid below. A cut-out garment is seen worn.
  const photoOf = (id: string): string | null => {
    const own = ctx.categories.find((c) => c.id === id)?.image_url;
    if (own) return own;
    const members = new Set(ctx.category_product_ids?.[id] ?? []);
    const shown = ctx.products.filter((p) => members.has(p.id) && p.image_url);
    const pick = shown[1] ?? shown[0];
    // None of its products is among those this page holds.
    if (!pick?.image_url) return ctx.category_covers?.[id]?.image ?? null;
    return (isCutOut(pick.image_url) && secondPhoto(pick)) || pick.image_url;
  };
  return (
    <section
      data-category-tiles={rows.length}
      style={{ "--cols": rows.length > 5 ? 3 : rows.length } as CSSProperties}
      className={cn("t1o-rooms", readsRtl(ctx.runtime.locale) && "[direction:rtl]")}
    >
      <OutfitStyle />
      {rows.map((c) => {
        const lines = posterLines(c.label, LINE, LINES);
        const photo = photoOf(c.id);
        return (
          <StoreLink key={c.id} href={c.href} data-category-line={c.id} aria-label={c.label} className="t1o-room">
            <span className="t1o-room-photo">
              {photo && (
                <Image
                  src={photo}
                  alt=""
                  fill
                  sizes="(min-width: 1024px) 34vw, 100vw"
                  unoptimized={!isOptimizableImageHost(photo)}
                  className={isCutOut(photo) ? "object-contain" : "object-cover"}
                />
              )}
            </span>
            <span className="t1o-room-word font-bk-display" style={{ "--stack": lines.length } as CSSProperties}>
              {lines.map((line) => (
                <Fit key={line} text={line} ghost />
              ))}
              {props.show_count && <small className="font-bk-body tabular-nums">{c.count}</small>}
            </span>
          </StoreLink>
        );
      })}
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "category_lines",
  category: "products",
  name: { en: "Departments in big words", ar: "الأقسام بكلمات كبيرة" },
  description: {
    en: "Every department as a photo with its name in very large letters under it, and its real count.",
    ar: "كل قسم صورة وتحتها اسمه بحروف كبيرة جداً، ويّاه عدد القطع الحقيقي.",
  },
  thumbnail: "/sections/category_lines.svg",
  valid_on: ["home", "category", "search"],
  schema,
  defaultProps: { limit: 6, show_count: true },
  render: CategoryLinesRender,
};

registerSection(definition);
export default definition;
