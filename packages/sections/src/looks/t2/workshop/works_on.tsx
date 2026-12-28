// =====================================================================
// Section — works_on
// =====================================================================
// On a product page, between the price and the button: does it do the
// shopper's job? The materials the tool works on hang there as sample tags,
// each with the material itself on it. The merchant ticks them on the product
// (the detail WORKS_ON_KEY); a word the store has no photo of is a tag with
// its name alone. A product without them shows nothing.
// =====================================================================

import Image from "next/image";
import { z } from "zod";
import { resolveI18n, WORKS_ON_KEY } from "@scheniders/shared";
import { readWorksOn, workedOnName } from "@scheniders/shared/works-on";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { cn } from "../../../helpers/utils";
import { flow, TITLE_BOX, wholeWords } from "../kit";
import { Paint } from "../paint";
import { WORKSHOP_PARTS } from "./css";

const schema = z.object({ heading_i18n: i18nStringOptional });
export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "يشتغل على", en: "Works on", ku: "کار دەکات لەسەر" },
};

/** A glue sticks to everything; past this the tags would push the button off a phone. */
const MOST = 12;

/** One row while each tag still has room for its name, then two, then three. */
const rowsFor = (count: number): number => Math.ceil(count / 4);

function WorksOn({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { locale } = ctx.runtime;
  const detail = ctx.product?.attributes?.find((a) => a.def.key === WORKS_ON_KEY);
  if (detail?.kind !== "text") return null;
  const materials = readWorksOn(resolveI18n(detail.value, locale)).slice(0, MOST);
  if (materials.length === 0) return null;
  const heading = resolveI18n(props.heading_i18n, locale).trim();
  const rows = rowsFor(materials.length);
  const inRow = Math.ceil(materials.length / rows);
  return (
    <section className="px-4 pb-1 pt-6">
      <Paint look="workshop" css={WORKSHOP_PARTS} />
      <div className={cn("mx-auto max-w-3xl", flow(locale))}>
        {heading && (
          <h2 data-i18n-field="heading_i18n" className="mb-2 font-bk-display text-[18px] font-extrabold leading-[max(1.4,var(--t2-lead,0))] text-bk-ink lg:text-[21px]">
            {heading}
          </h2>
        )}
        <ul className="grid gap-2 lg:gap-3" style={{ gridTemplateColumns: `repeat(${inRow},minmax(0,1fr))` }}>
          {materials.map((one) => {
            const name = workedOnName(one, locale);
            return (
              <li key={name} className="ws-sample">
                {one.id && (
                  <span className={cn("relative block", rows > 2 ? "h-[48px] lg:h-[72px]" : "h-[62px] lg:h-[96px]")}>
                    <Image src={`/materials/${one.id}.webp`} alt="" fill sizes={`(max-width:1023px) ${Math.round(100 / inRow)}vw, ${Math.round(600 / inRow)}px`} className="object-cover" />
                  </span>
                )}
                {/* A name alone stands under the eyelet, not behind it. */}
                <span
                  className={cn(
                    "flex flex-1 items-center justify-center px-1.5 py-1 text-center font-bk-display font-extrabold leading-[1.5] text-bk-ink",
                    !one.id && "min-h-[62px] pt-5",
                    TITLE_BOX,
                  )}
                >
                  <span style={wholeWords(name, "18px")}>{name}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "works_on",
  category: "content",
  name: { en: "What it works on", ar: "يشتغل على شنو" },
  description: {
    en: "The materials a tool works on, each with a photo: wood, metal, brick and more. You tick them on the product.",
    ar: "المواد اللي تشتغل عليها العدّة، كل وحدة بصورتها: خشب، حديد، طابوق وغيرها. تختارها من صفحة المنتج.",
  },
  showsWhen: {
    en: "Shows on products with «Works on» filled in.",
    ar: "يظهر بالمنتجات اللي مكتوب عليها «يشتغل على».",
    at: "products",
    waitsFor: "product",
  },
  thumbnail: "/sections/works_on.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  render: WorksOn,
  needsProductAttributes: true,
};

registerSection(definition);
export default definition;
