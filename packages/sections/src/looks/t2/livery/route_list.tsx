// =====================================================================
// Section — route_list
// =====================================================================
// The shop's categories written on a big road sign: a name, an arrow and how
// many products are down that way. The count is the shop's own, and stays off
// the sign while a category holds a single product: a row of ones only makes a
// young shop look empty.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { formatPieces } from "../../../helpers/format";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { doorPicks, doorSchema, resolveDoors } from "../doors";
import { T2Icon } from "../icons";
import { nameWidth } from "../../../helpers/name-width";
import { flow, oneSize, TITLE_BOX } from "../kit";
import { Pic } from "../pic";
import { Paint } from "../paint";
import { LIVERY_PARTS } from "./css";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  /** Empty = the shop's own categories. */
  items: z.array(doorSchema).max(8),
});
export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "وين رايح؟", en: "Where to?", ku: "بۆ کوێ دەچیت؟" },
  items: [],
};

function RouteList({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { locale } = ctx.runtime;
  const doors = resolveDoors(props.items, ctx, 8);
  if (doors.length < 2) return null;
  const heading = resolveI18n(props.heading_i18n, locale).trim();
  const counted = doors.every((d) => d.count !== 1);
  // A road sign has one size of letters: the longest name says how large, down to where it takes a second line.
  // So every name has the same room, whether its row has a photo or is as wide as two (the first of an odd number).
  const longest = doors.reduce((a, d) => (nameWidth(d.label) > nameWidth(a) ? d.label : a), "");
  const pictured = doors.some((d) => d.image);
  const room = pictured ? "lg:[li:first-child:nth-last-child(odd)_&]:max-w-[calc(50%-13rem)]" : "lg:[li:first-child:nth-last-child(odd)_&]:max-w-[calc(50%-6rem)]";
  return (
    <section className={cn("px-2.5 pt-16 lg:px-8 lg:pt-28", flow(locale))}>
      <Paint look="livery" css={LIVERY_PARTS} />
      <div className="mx-auto max-w-[92rem]">
        <div className="relative rounded-[30px] bg-bk-primary p-2 text-bk-on-primary lg:rounded-[44px] lg:p-3">
          <div className="rounded-[23px] border-[3px] border-current px-5 pb-3 pt-6 lg:rounded-[34px] lg:border-4 lg:px-12 lg:pb-8 lg:pt-10">
            {heading && (
              <h2 data-i18n-field="heading_i18n" className="font-bk-body text-[17px] font-bold lg:text-[22px]">
                {heading}
              </h2>
            )}
            <ul className="mt-2 lg:grid lg:grid-cols-2 lg:gap-x-16">
              {doors.map((d) => (
                <li key={d.key} className="border-b-2 border-current/20 last:border-b-0 lg:[&:first-child:nth-last-child(odd)]:col-span-2 lg:[&:nth-last-child(2)]:border-b-0">
                  <StoreLink href={d.href} className="group flex min-h-[92px] items-center gap-4 py-2 lg:min-h-[128px]">
                    <span className={cn("me-auto min-w-0 flex-1", TITLE_BOX, room)}>
                      <span className="block text-balance pb-[.14em] font-bk-display text-[28px] font-black leading-[max(1.28,var(--t2-lead,0))] lg:text-[60px]" style={oneSize(longest, d.label, "clamp(38px,11.5vw,76px)", 26)}>
                        {d.label}
                      </span>
                      {counted && d.count !== null && (
                        <span className="block font-bk-body text-[14px] font-medium tabular-nums">{formatPieces(d.count, locale)}</span>
                      )}
                    </span>
                    {pictured && (
                      <span className={cn("relative h-[68px] w-[68px] shrink-0 overflow-hidden rounded-2xl lg:h-[96px] lg:w-[96px]", d.image && "bg-bk-surface-alt")}>
                        {d.image && <Pic src={d.image} alt="" sizes="96px" className="p-1.5" />}
                      </span>
                    )}
                    <T2Icon name={locale === "en" ? "forward" : "back"} className="h-9 w-9 shrink-0 transition-transform group-hover:-translate-x-1.5 motion-reduce:transition-none lg:h-12 lg:w-12" />
                  </StoreLink>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div aria-hidden="true" className="flex justify-between px-[16%]">
          <span className="h-14 w-4 bg-bk-ink/70 lg:h-24 lg:w-6" />
          <span className="h-14 w-4 bg-bk-ink/70 lg:h-24 lg:w-6" />
        </div>
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "route_list",
  category: "products",
  name: { en: "Categories on a road sign", ar: "التصنيفات على لوحة طريق" },
  description: {
    en: "Your categories in very large type on a road sign, with their number of products once each holds two or more.",
    ar: "تصنيفاتك بخط كبير على لوحة طريق، ويطلع عدد منتجاتهم من يصير بكل تصنيف منتجين أو أكثر.",
  },
  showsWhen: { en: "Needs 2 categories with products in them.", ar: "يحتاج تصنيفين بيهم منتجات.", at: "categories" },
  thumbnail: "/sections/route_list.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  picks: doorPicks,
  render: RouteList,
};

registerSection(definition);
export default definition;
