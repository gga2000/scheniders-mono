// =====================================================================
// Section — box_lids (the Boxes departments)
// =====================================================================
// One big photo of a box being opened, and the shop's departments beside it
// as very large words, each a way in. Once the merchant says where the main
// thing in the photo stands, a computer sets the words on its other side;
// without that, and on a phone, they stand on the page next to the photo, so
// they read over any picture. A department shows only while it has something
// in it. A shop without departments says one line that leads to every
// product. No photo: the words stand alone.
// =====================================================================

import Image from "next/image";
import type { CSSProperties } from "react";
import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { Fit, posterLines } from "../../../helpers/fit";
import { isOptimizableImageHost } from "../../../helpers/image";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { buildDrawerCategories } from "../../../site_header.drawer-data";
import { BoxesStyle } from "./skin";
import { boxString } from "./strings";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  sub_i18n: i18nStringOptional,
  image_url: z.string().describe("image"),
  /** Where the main thing stands in the photo, left to right, in percent:
   *  what a phone keeps of a wide picture, and the side the words leave free. */
  focus_x: z.number().int().min(0).max(100).optional(),
  /** The last word: every product. Empty = not drawn. */
  see_all_label_i18n: i18nStringOptional,
});

type Props = z.infer<typeof schema>;

const LIMIT = 6;
/** Letters in one line of a name: fewer when it has the photo to itself. */
const LINE = 10;
const LINE_ALONE = 6;

function BoxLidsRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const all = resolveI18n(props.see_all_label_i18n, locale);
  const rows = buildDrawerCategories(ctx.categories, ctx.products, ctx.category_product_ids).slice(0, LIMIT);
  const words =
    rows.length === 0
      ? [{ id: "all", href: "/products", label: boxString("no_departments", locale) }]
      : [...rows, ...(all ? [{ id: "all", href: "/products", label: all }] : [])];
  const set = words.map((w) => ({ ...w, lines: posterLines(w.label, words.length > 1 ? LINE : LINE_ALONE, 2) }));
  const image = props.image_url.trim();
  // Words about departments would be untrue in a shop without any.
  const heading = rows.length > 0 && resolveI18n(props.heading_i18n, locale);
  const sub = rows.length > 0 && resolveI18n(props.sub_i18n, locale);
  const beside = image !== "" && props.focus_x !== undefined;

  return (
    <section
      data-box-lids={rows.length}
      data-side={beside ? (Number(props.focus_x) < 50 ? "right" : "left") : undefined}
      className={cn("t1b-depts font-bk-body", rtl && "[direction:rtl]")}
      style={{ "--n": set.reduce((n, w) => n + w.lines.length, 0), ...(beside && { "--focus": `${props.focus_x}%` }) } as CSSProperties}
    >
      <BoxesStyle />
      <div className="t1b-depts-words">
        {heading && (
          <h2 data-i18n-field="heading_i18n" className="t1b-depts-title font-bk-display">
            {heading}
          </h2>
        )}
        {sub && (
          <p data-i18n-field="sub_i18n" className="t1b-sub">
            {sub}
          </p>
        )}
        <ul className="font-bk-display">
          {set.map((w) => (
            <li key={w.id}>
              <StoreLink href={w.href} aria-label={w.label}>
                <span>
                  {w.lines.map((line) => (
                    <Fit key={line} text={line} ghost />
                  ))}
                </span>
                <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} />
              </StoreLink>
            </li>
          ))}
        </ul>
      </div>
      {image && (
        <div className="t1b-depts-photo">
          <Image src={image} alt="" fill sizes="(max-width: 1023px) 165vw, 100vw" unoptimized={!isOptimizableImageHost(image)} className="object-cover" />
        </div>
      )}
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "box_lids",
  category: "products",
  name: { en: "Departments beside an opened box", ar: "الأقسام يم علبة مفتوحة" },
  description: {
    en: "One big photo with your departments beside it in very large words, each opening its products.",
    ar: "صورة كبيرة ويمها أقسامك بكلمات كبيرة جداً، وكل كلمة تفتح منتجاتها.",
  },
  thumbnail: "/sections/box_lids.svg",
  valid_on: ["home", "about"],
  schema,
  defaultProps: { image_url: "" },
  render: BoxLidsRender,
};

registerSection(definition);
export default definition;
