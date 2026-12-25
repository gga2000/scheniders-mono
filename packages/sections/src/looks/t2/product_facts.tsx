// =====================================================================
// Section — product_facts
// =====================================================================
// What a product is, in the shop's own words, then its facts as a table:
// its attributes and its size, and its highlight cards when it has none. Longer
// highlight cards read as short paragraphs under the table, beside their
// photo. The parts the owner added to the product page (a warranty line, a
// list, a table) stand where he put them, and a built-in part he renamed
// wears his name. The table is drawn by the look the store wears (`style`);
// nothing is invented, and a product with nothing to say shows nothing.
// =====================================================================

import type { ReactNode } from "react";
import { z } from "zod";
import { CAR_FIT_KEY, pieceSizeNamed, resolveI18n, type LocaleCode, type PlacedPart } from "@scheniders/shared";
import { readCarFits, writeCarFits } from "@scheniders/shared/car-fit";
import { i18nStringOptional } from "../../_schema";
import { registerSection } from "../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../_types";
import type { Product } from "../../types";
import { partsAt } from "../../helpers/page-parts-block";
import { RichText } from "../../helpers/rich-text";
import { cn } from "../../helpers/utils";
import { flow, productSpecs, type Spec } from "./kit";
import { Pic } from "./pic";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  /** "tiles" = numbers in tiles; "rows" = a ruled list; "plate" = a framed
   *  maker's plate. */
  style: z.enum(["tiles", "rows", "plate"]),
  show_description: z.boolean(),
});
export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "المواصفات", en: "Specifications", ku: "تایبەتمەندییەکان" },
  style: "rows",
  show_description: true,
};

type Style = Props["style"];

const BOX: Record<Style, string> = {
  tiles: "grid grid-cols-2 gap-1.5",
  rows: "border-t border-bk-ink/20",
  plate: "rounded-bk-card border-2 border-current p-1.5 [&>div:last-child]:border-0",
};
const ROW: Record<Style, string> = {
  tiles: "flex min-h-24 flex-col justify-between gap-3 rounded-[20px] bg-bk-surface-alt p-4",
  rows: "flex items-baseline justify-between gap-6 border-b border-bk-ink/20 py-3.5",
  plate: "flex items-baseline justify-between gap-6 border-b border-bk-ink/25 px-3 py-2.5",
};
/** The owner's own table, in the same three hands. */
const TABLE: Record<Style, string> = {
  tiles: "overflow-hidden rounded-[20px] bg-bk-surface-alt px-1.5 py-1 [&_tr:last-child]:border-0",
  rows: "border-t border-bk-ink/20",
  plate: "rounded-bk-card border-2 border-current p-1.5 [&_tr:last-child]:border-0",
};

const WORDS = "whitespace-pre-line font-bk-body text-[16px] leading-[1.9]";

/** One stretch of the page under its title; `part` marks one of the owner's. */
function Chapter({ title, field, part, children }: { title: string; field?: string; part?: PlacedPart["kind"]; children: ReactNode }) {
  return (
    <div data-page-part={part} className="mt-7 first:mt-0">
      {title && (
        <h2 data-i18n-field={field} className="mb-3 font-bk-display text-[22px] font-bold leading-snug">
          {title}
        </h2>
      )}
      {children}
    </div>
  );
}

const DIMENSIONS = { ar: "الأبعاد", en: "Dimensions", ku: "قەبارە" };

/** The facts: the cars it fits said in the shopper's language, then its real
 *  size. Each is left out on a page where a section of its own says it. */
function factsOf(p: Product, { locale, page_section_types: page = [] }: SectionRenderContext["runtime"]): Spec[] {
  const specs = productSpecs(p, locale, { lists: true }).flatMap((s) => {
    if (s.key !== CAR_FIT_KEY) return [s];
    if (page.includes("car_check")) return [];
    const fits = readCarFits(s.value);
    return fits ? [{ ...s, value: writeCarFits(fits, locale) }] : [];
  });
  const drawn = !!p.image_url && !!p.dimensions?.height_cm && page.some((type) => type === "product_size" || type === "fit_preview");
  const size = p.dimensions && !drawn ? pieceSizeNamed(p.dimensions, locale) : null;
  return [...specs.slice(0, 16), ...(size ? [{ key: "dimensions", label: resolveI18n(DIMENSIONS, locale), value: size }] : [])];
}

/** Tiles stand in pairs: a long value takes the row, and so does a tile
 *  with nothing beside it. */
function wideTiles(specs: Spec[]): boolean[] {
  const wide = specs.map((s) => s.value.length > 22);
  let alone = -1;
  wide.forEach((isWide, i) => {
    if (isWide && alone >= 0) wide[alone] = true;
    alone = isWide || alone >= 0 ? -1 : i;
  });
  if (alone >= 0) wide[alone] = true;
  return wide;
}

function OwnTable({ rows, style }: { rows: string[][]; style: Style }) {
  const width = Math.max(...rows.map((row) => row.length));
  const cells = (row: string[]) => Array.from({ length: width }, (_, i) => row[i] ?? "");
  const [head = [], ...body] = rows;
  return (
    <div className={cn("overflow-x-auto", TABLE[style])}>
      <table className="w-full border-collapse font-bk-body text-[15px]">
        <thead>
          <tr className="border-b border-bk-ink/25">
            {cells(head).map((cell, i) => (
              <th key={i} scope="col" className="px-3 py-2.5 text-start text-[13px] font-normal text-bk-ink-soft">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((row, r) => (
            <tr key={r} className="border-b border-bk-ink/20">
              {cells(row).map((cell, i) => (
                <td key={i} className="px-3 py-2.5 text-start font-bold tabular-nums">
                  <bdi>{cell}</bdi>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function OwnPart({ part, style, locale }: { part: PlacedPart; style: Style; locale: LocaleCode }) {
  switch (part.kind) {
    case "table":
      return <OwnTable rows={part.rows} style={style} />;
    case "list":
      return (
        <div className={WORDS}>
          <RichText blocks={[{ kind: "list", ordered: false, items: part.items.map((text) => [{ text }]) }]} locale={locale} headingClassName="font-bk-display" />
        </div>
      );
    case "fixed":
      return <p className={cn(WORDS, "bg-bk-surface-alt p-4 text-[15px]", style === "tiles" ? "rounded-[20px]" : "rounded-bk-card")}>{part.text}</p>;
    default:
      return <p className={WORDS}>{part.text}</p>;
  }
}

function ProductFacts({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const p = ctx.product;
  if (!p) return null;
  const { locale } = ctx.runtime;
  const specs = factsOf(p, ctx.runtime);
  const wide = props.style === "tiles" ? wideTiles(specs) : [];
  const said = new Set(specs.map((s) => s.key));
  const notes = (p.feature_cards ?? []).filter((f) => f.title.trim() && !said.has(f.title.trim()));
  const text = props.show_description ? (p.description?.trim() ?? "") : "";
  if (specs.length === 0 && notes.length === 0 && !text && !p.page_parts?.length) return null;

  const own = (at: PlacedPart["at"]) =>
    partsAt(p.page_parts, at).map((part) => (
      <Chapter key={part.id} title={part.name} part={part.kind}>
        <OwnPart part={part} style={props.style} locale={locale} />
      </Chapter>
    ));

  return (
    <section className="px-4 py-4">
      <div className={cn("mx-auto max-w-xl text-bk-ink", flow(locale))}>
        {own("top")}
        {text && (
          <Chapter title={p.description_title ?? ""}>
            {p.description_rich ? (
              <div className={WORDS}>
                <RichText blocks={p.description_rich} locale={locale} headingClassName="font-bk-display" />
              </div>
            ) : (
              <p className={WORDS}>{text}</p>
            )}
          </Chapter>
        )}
        {own("description")}
        {specs.length > 0 && (
          <Chapter title={p.specs_title || resolveI18n(props.heading_i18n, locale).trim()} field="heading_i18n">
            <dl data-facts={props.style} className={BOX[props.style]}>
              {specs.map((s, i) => (
                <div key={s.key} className={cn(ROW[props.style], wide[i] && "col-span-2")}>
                  <dt className="shrink-0 font-bk-body text-[13px] text-bk-ink-soft">{s.label}</dt>
                  <dd className={cn("font-bk-display font-bold leading-snug", props.style !== "tiles" ? "[unicode-bidi:isolate] text-end text-[16px]" : s.value.length > 40 ? "text-[17px]" : "text-[20px]")}>
                    <bdi>{s.value}</bdi>
                  </dd>
                </div>
              ))}
            </dl>
          </Chapter>
        )}
        {notes.length > 0 && (
          <Chapter title={p.feature_cards_title ?? ""}>
            <ul className="space-y-6">
              {notes.map((n) => (
                <li key={n.title} className={cn("flex gap-4", n.body.trim() ? "items-start" : "items-center")}>
                  {n.image_url && (
                    <span className="relative block size-24 shrink-0 overflow-hidden rounded-bk-card bg-bk-surface-alt">
                      <Pic src={n.image_url} alt="" sizes="96px" mode="fill" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <h3 className="font-bk-display text-[18px] font-bold leading-snug">{n.title}</h3>
                    {n.body.trim() && <p className="mt-1 whitespace-pre-line font-bk-body text-[15px] leading-[1.9]">{n.body}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </Chapter>
        )}
        {own("end")}
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "product_facts",
  category: "content",
  name: { en: "Description and facts", ar: "الوصف والمواصفات" },
  description: {
    en: "The product's description, then its facts as tiles, a list or a maker's plate, its notes, and the parts you added to the product page.",
    ar: "وصف المنتج، وبعده مواصفاته كمربعات أو قائمة أو لوحة مصنع، وملاحظاته، والأجزاء اللي ضفتها لصفحة المنتج.",
  },
  showsWhen: { en: "Shows on products that have a description, details or notes.", ar: "يظهر بالمنتجات اللي عليها وصف أو مواصفات أو ملاحظات.", at: "products", waitsFor: "product" },
  thumbnail: "/sections/product_facts.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  render: ProductFacts,
  needsProductAttributes: true,
};

registerSection(definition);
export default definition;
