// =====================================================================
// Section — bento_links
// =====================================================================
// The shop's categories as one tight block of tiles of different sizes, each
// a word and one product coming in from the corner. One tile wears the
// brand colour. The merchant's own entries, or the live categories.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { doorPicks, doorSchema, resolveDoors } from "../doors";
import { flow } from "../kit";
import { isCutOut, Pic } from "../pic";
import { Paint } from "../paint";
import { VOLT_PARTS } from "./css";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  items: z.array(doorSchema).max(8),
});
export type Props = z.infer<typeof schema>;

const defaultProps: Props = { heading_i18n: undefined, items: [] };

/** Two categories stand side by side, equally tall. */
const PAIR = "min-h-[280px] lg:min-h-[520px]";
/** Where each tile sits: phone (2 columns) then computer (4 columns). */
const SPOTS = [
  "row-span-2 min-h-[342px] lg:min-h-[520px]",
  "min-h-[168px]",
  "min-h-[168px]",
  "col-span-2 min-h-[176px] lg:col-span-1 lg:row-span-2",
  "min-h-[170px]",
  "min-h-[170px]",
  "min-h-[150px]",
  "min-h-[150px]",
];

function BentoLinks({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { locale } = ctx.runtime;
  const doors = resolveDoors(props.items, ctx, 8);
  if (doors.length < 2) return null;
  const heading = resolveI18n(props.heading_i18n, locale).trim();
  return (
    <section className={cn("px-2 py-1.5 lg:px-4 lg:py-2", flow(locale))}>
      <Paint look="volt" css={VOLT_PARTS} />
      <div className="mx-auto max-w-[92rem]">
        {heading && (
          <h2 data-i18n-field="heading_i18n" className="mb-4 mt-8 px-2 font-bk-display text-[34px] font-bold leading-[1.25] lg:text-[56px]">
            {heading}
          </h2>
        )}
        <ul className={cn("grid grid-flow-dense grid-cols-2 gap-1.5 lg:gap-2", doors.length === 2 ? "lg:grid-cols-2" : doors.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4")}>
          {doors.map((d, i) => {
            const wide = i === 3;
            const own = !isCutOut(d.image);
            const last = i === doors.length - 1 && i > 3 && (doors.length - 4) % 2 === 1;
            return (
              <li key={d.key} className={cn("volt-rise", doors.length === 2 ? PAIR : SPOTS[i], last && "col-span-2", doors.length <= 4 && "lg:row-span-2")}>
                <StoreLink
                  href={d.href}
                  className={cn(
                    "group relative flex h-full overflow-hidden rounded-[24px] p-4 lg:p-6",
                    "bg-bk-surface-alt text-bk-ink",
                    i === 0 && "items-end p-0 lg:p-0",
                  )}
                >
                  <span
                    className={cn(
                      "relative z-10 font-bk-display text-[21px] font-bold leading-[1.3] lg:text-[30px]",
                      i === 0 && "w-full bg-bk-primary px-4 py-5 text-[26px] text-bk-on-primary lg:px-6 lg:py-8 lg:text-[40px]",
                    )}
                  >
                    {d.label}
                    {d.count !== null && <bdi className="ms-2 align-top font-bk-body text-[13px] font-medium tabular-nums">{d.count}</bdi>}
                  </span>
                  <span
                    className={cn(
                      "absolute transition-transform duration-500 motion-reduce:transition-none",
                      !own && "group-hover:-translate-y-2",
                      // A cut-out leans out of the tile; a shop's own photo fills the part under the name.
                      own && i === 0 && "inset-x-0 bottom-[70px] top-0 overflow-hidden lg:bottom-[110px]",
                      own && i > 0 && (wide || last) && "inset-y-0 end-0 w-[56%] overflow-hidden lg:start-0 lg:top-[84px] lg:w-auto",
                      own && i > 0 && !wide && !last && "inset-x-0 bottom-0 top-[58px] overflow-hidden lg:top-[84px]",
                      !own && i === 0 && "inset-x-2 bottom-20 top-3 lg:bottom-32 lg:top-8",
                      !own && i > 0 && (wide || last) && "-bottom-8 -top-2 end-3 w-[58%] lg:inset-x-6 lg:bottom-4 lg:top-[30%] lg:w-auto",
                      !own && i > 0 && !wide && !last && cn("-bottom-5 -end-2 h-[88%] w-[80%]", doors.length <= 4 && "lg:inset-x-6 lg:bottom-4 lg:top-[30%] lg:h-auto lg:w-auto"),
                    )}
                  >
                    <Pic src={d.image} alt="" sizes={i === 0 ? "(max-width:1024px) 50vw, 25vw" : "(max-width:1024px) 40vw, 22vw"} />
                  </span>
                </StoreLink>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "bento_links",
  category: "products",
  name: { en: "Category tiles, mixed sizes", ar: "مربعات التصنيفات بأحجام مختلفة" },
  description: {
    en: "The shop's categories as tiles of different sizes, each with a product photo.",
    ar: "تصنيفات متجرك كمربعات بأحجام مختلفة، وبكل واحد صورة منتج.",
  },
  showsWhen: { en: "Needs 2 categories with products in them.", ar: "يحتاج تصنيفين بيهم منتجات.", at: "categories" },
  thumbnail: "/sections/bento_links.svg",
  valid_on: ["home", "category", "search"],
  schema,
  defaultProps,
  picks: doorPicks,
  render: BentoLinks,
};

registerSection(definition);
export default definition;
