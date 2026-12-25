// =====================================================================
// Section — product_size
// =====================================================================
// The product on its own page, standing at its real size against a tiled
// wall: the tiles are the ruler, a room door stands beside anything tall,
// and the small ones sit on a cupboard. Drawn from the size the merchant
// entered; a product without one shows nothing.
// =====================================================================

import { z } from "zod";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { cn } from "../../../helpers/utils";
import { flow } from "../kit";
import { isCutOut, Pic } from "../pic";
import { Paint } from "../paint";
import { ENAMEL_PARTS } from "./css";

const schema = z.object({
  heading_i18n: i18nStringOptional,
});
export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شكد ياخذ مكان؟", en: "How much room it takes", ku: "چەند شوێن دەگرێت؟" },
};

const TEXT = {
  cm: { ar: "{n} سم", en: "{n} cm", ku: "{n} سم" },
  tile: { ar: "كل كاشية {n} سم", en: "Each tile is {n} cm", ku: "هەر کاشییەک {n} سم" },
  depth: { ar: "العمق {n} سم", en: "{n} cm deep", ku: "قووڵی {n} سم" },
  door: { ar: "باب غرفة", en: "A room door", ku: "دەرگای ژوور" },
} as const;
const say = (k: keyof typeof TEXT, l: LocaleCode, n: number | string = "") => (TEXT[k][l] ?? TEXT[k].ar).replace("{n}", String(n));

/** From this height a piece stands on the floor, beside a door. */
const TALL_FROM_CM = 60;
const DOOR = { width: 90, height: 200 };
const cm = (n: number) => `calc(var(--cm) * ${n})`;
const LABEL = "whitespace-nowrap rounded-full bg-bk-primary px-3 font-bk-display text-[17px] font-bold leading-[1.75] text-bk-on-primary lg:px-4 lg:text-[24px]";

function ProductSize({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const p = ctx.product;
  const size = p?.dimensions;
  if (!p?.image_url || !size?.height_cm) return null;
  const { locale } = ctx.runtime;
  const { width_cm: width, height_cm: height, depth_cm: depth } = size;
  const tall = height >= TALL_FROM_CM;
  /** How many centimetres the wall shows from the ground up; a phone steps back
   *  further from a wide piece, so both of its labels stay on the screen. */
  const view = tall ? Math.max(DOOR.height + 18, height + 34) : Math.max(height * 1.55, width * 0.95);
  const phoneView = Math.max(view, width * 1.55);
  const tile = tall ? 20 : view > 45 ? 10 : 5;
  const heading = resolveI18n(props.heading_i18n, locale).trim();
  return (
    <section className={cn("mt-10 overflow-hidden text-bk-ink lg:mt-16", flow(locale))}>
      <Paint look="enamel" css={ENAMEL_PARTS} />
      {heading && (
        <h2 data-i18n-field="heading_i18n" className="mb-5 text-balance px-5 text-center font-bk-display text-[36px] font-bold leading-[1.4] text-bk-primary lg:mb-8 lg:text-[60px]">
          {heading}
        </h2>
      )}
      <div
        className="[--view:var(--phone-view)] [--wall:360px] lg:[--view:var(--wide-view)] lg:[--wall:min(600px,64svh)]"
        style={{
          ["--phone-view" as string]: Math.round(phoneView),
          ["--wide-view" as string]: Math.round(view),
          ["--cm" as string]: "calc(var(--wall) / var(--view))",
          ["--tile" as string]: cm(tile),
        }}
      >
        <div className={cn("en-wall relative flex h-[var(--wall)] items-end [direction:ltr]", tall ? "justify-end pr-[68px] lg:justify-center lg:pr-0" : "justify-center")}>
          {tall && (
            <div aria-hidden="true" className="absolute bottom-0 left-[-6%] lg:left-[16%]" style={{ width: cm(DOOR.width), height: cm(DOOR.height) }}>
              <span className="absolute inset-0 border-x-[7px] border-t-[7px] border-bk-primary bg-bk-surface lg:border-x-[12px] lg:border-t-[12px]" />
              <span className="absolute inset-x-[22%] bottom-[8%] top-[56%] rounded-[4px] shadow-[inset_0_0_0_2px_color-mix(in_srgb,var(--bk-ink)_18%,transparent)]" />
              <span className="absolute inset-x-[22%] bottom-[50%] top-[10%] rounded-[4px] shadow-[inset_0_0_0_2px_color-mix(in_srgb,var(--bk-ink)_18%,transparent)]" />
              <span className="absolute right-[11%] top-[52%] h-2.5 w-2.5 rounded-full bg-bk-primary lg:h-4 lg:w-4" />
              <span className="absolute inset-x-0 top-[27%] text-center font-bk-display text-[15px] font-bold leading-[1.5] text-bk-primary lg:text-[22px]">
                {say("door", locale)}
                <bdi className="block">{say("cm", locale, DOOR.height)}</bdi>
              </span>
            </div>
          )}
          <div className="relative shrink-0" style={{ width: cm(width), height: cm(height) }}>
            {/* The room it needs, marked on the wall like the space slider does; the photo's white
                ground melts into it, so a white fridge stays whole. */}
            <span aria-hidden="true" className="absolute -inset-x-2 -top-2 bottom-0 border-x-2 border-t-2 border-dashed border-bk-primary bg-bk-surface lg:-inset-x-3 lg:-top-3" />
            <span className={cn("en-stand absolute inset-0 block", isCutOut(p.image_url) && "mix-blend-multiply")}>
              <Pic src={p.image_url} alt="" sizes="(max-width:1024px) 70vw, 600px" className="object-bottom" />
            </span>
            <span aria-hidden="true" className="absolute inset-x-0 -top-6 h-2 border-x-[2.5px] border-t-[2.5px] border-bk-primary lg:-top-9 lg:h-3" />
            <bdi className={cn(LABEL, "absolute -top-6 left-1/2 -translate-x-1/2 -translate-y-1/2 lg:-top-9")}>{say("cm", locale, width)}</bdi>
            <span aria-hidden="true" className="absolute inset-y-0 -right-6 w-2 border-y-[2.5px] border-r-[2.5px] border-bk-primary lg:-right-9 lg:w-3" />
            <bdi className={cn(LABEL, "absolute -right-6 top-1/2 -translate-y-1/2 translate-x-1/2 lg:-right-9")}>{say("cm", locale, height)}</bdi>
          </div>
        </div>
        {tall ? (
          <div className="en-floor h-[44px] border-t-[3px] border-bk-primary" aria-hidden="true" />
        ) : (
          <div aria-hidden="true">
            <div className="h-3 bg-bk-primary lg:h-4" />
            <div className="grid h-[52px] grid-cols-2 lg:h-[72px] lg:grid-cols-4">
              <span className="en-door !bg-bk-surface" />
              <span className="en-door !bg-bk-surface" />
              <span className="en-door hidden !bg-bk-surface lg:block" />
              <span className="en-door hidden !bg-bk-surface lg:block" />
            </div>
          </div>
        )}
        <p className="flex justify-center gap-6 px-5 py-4 font-bk-body text-[15px] font-medium lg:text-[18px]">
          <span>{say("tile", locale, tile)}</span>
          {depth ? <span>{say("depth", locale, depth)}</span> : null}
        </p>
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "product_size",
  category: "content",
  name: { en: "At its real size", ar: "بحجمه الحقيقي" },
  description: {
    en: "The product against a tiled wall at its real size, beside a door if it is tall. Needs the size on the product.",
    ar: "المنتج كدام حايط كاشي بحجمه الحقيقي، ويمه باب إذا طويل. يحتاج قياس المنتج.",
  },
  showsWhen: { en: "Shows on products that have a photo and a height.", ar: "يظهر بالمنتجات اللي عليها صورة وارتفاع.", at: "products", waitsFor: "product" },
  thumbnail: "/sections/product_size.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  render: ProductSize,
};

registerSection(definition);
export default definition;
