// =====================================================================
// Section — outfit_scene
// =====================================================================
// One photo across the whole screen and a very large line. Once the merchant
// says where the people stand in it, a computer sets the line on the empty
// side; without that, and on a phone, it stands over the lower edge, half on
// the photo and half on the page, so it reads over any picture. (On our own
// photo it stands on the floor in front of them.) The products
// worn are listed with their prices and their sum when the merchant names
// them; until then nothing claims to be in the photo. No photo, no section.
// =====================================================================

import Image from "next/image";
import type { CSSProperties } from "react";
import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { formatPrice } from "../../../helpers/format";
import { isOptimizableImageHost } from "../../../helpers/image";
import { pickedProducts, picksFrom } from "../../../helpers/picked-products";
import { cardName } from "../../../helpers/product-name";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { isCutOut, isTogether } from "../cutout";
import { Fit, posterLines } from "../../../helpers/fit";
import { OutfitStyle } from "./skin";
import { outfitString } from "./strings";

const schema = z.object({
  image_url: z.string().describe("image"),
  /** Where the people stand in the photo, left to right, in percent: what a
   *  phone keeps of a wide picture. */
  focus_x: z.number().int().min(0).max(100).optional(),
  heading_i18n: i18nStringOptional,
  /** The products worn in the photo, top to bottom. */
  worn_product_ids: z.array(z.string()).max(4),
  link_label_i18n: i18nStringOptional,
  link_href: z.string(),
});

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  image_url: "",
  heading_i18n: { ar: "كله سوا", en: "All of it, together", ku: "هەمووی پێکەوە" },
  worn_product_ids: [],
  link_label_i18n: { ar: "شوف كل القطع", en: "See every piece", ku: "هەموو پارچەکان ببینە" },
  link_href: "/products",
};

/** Letters in one line of the title: along the photo's edge, and stacked
 *  beside the people. */
const LINE = 9;
const STACK_LINE = 7;

function OutfitSceneRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const image = props.image_url.trim();
  if (!image) return null;
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const heading = resolveI18n(props.heading_i18n, locale);
  const lines = posterLines(heading, LINE, 2);
  const beside = props.focus_x !== undefined;
  const stack = beside ? posterLines(heading, heading.length > 2 * STACK_LINE ? STACK_LINE : 1, heading.length > 3 * STACK_LINE ? 3 : 2) : [];
  const link = resolveI18n(props.link_label_i18n, locale);
  const worn = pickedProducts(props.worn_product_ids, ctx).filter((p) => !p.is_archived);
  return (
    <section
      data-outfit-scene={worn.length}
      data-floor={isTogether(image) || undefined}
      data-side={beside ? (Number(props.focus_x) < 50 ? "right" : "left") : undefined}
      className={cn("t1o-scene font-bk-body", rtl && "[direction:rtl]")}
      style={beside ? ({ "--focus": `${props.focus_x}%`, "--stack": stack.length } as CSSProperties) : undefined}
    >
      <OutfitStyle />
      <div className="t1o-scene-photo">
        <Image src={image} alt="" fill sizes="(max-width: 1023px) 180vw, 100vw" unoptimized={!isOptimizableImageHost(image)} className="object-cover" />
        {stack.length > 0 && (
          <div className="t1o-scene-stack font-bk-display">
            {stack.map((line) => (
              <Fit key={line} text={line} ghost />
            ))}
          </div>
        )}
      </div>
      {lines.length > 0 && (
        <h2 className="t1o-scene-title font-bk-display">
          {lines.map((line) => (
            <Fit key={line} text={line} field={lines.length === 1 ? "heading_i18n" : undefined} />
          ))}
        </h2>
      )}
      {worn.length > 0 && (
        <div className="t1o-scene-worn">
          {worn.map((p) => (
            <StoreLink key={p.id} href={`/products/${encodeURIComponent(p.slug ?? p.id)}`} className="t1o-scene-row">
              <span className="t1o-scene-pic">
                {p.image_url && (
                  <Image
                    src={p.image_url}
                    alt=""
                    fill
                    sizes="56px"
                    unoptimized={!isOptimizableImageHost(p.image_url)}
                    className={isCutOut(p.image_url) ? "object-contain" : "object-cover"}
                  />
                )}
              </span>
              <span data-i18n-field className="min-w-0 flex-1 truncate">
                {cardName(p)}
              </span>
              <bdi className="tabular-nums">{formatPrice(p.price, locale)}</bdi>
            </StoreLink>
          ))}
          {worn.length > 1 && (
            <p className="t1o-scene-row t1o-scene-sum justify-between">
              <span>{outfitString("total", locale)}</span>
              <bdi className="tabular-nums">{formatPrice(worn.reduce((sum, p) => sum + p.price, 0), locale)}</bdi>
            </p>
          )}
        </div>
      )}
      {link && (
        <StoreLink href={props.link_href || "/products"} className="t1o-scene-go">
          <span data-i18n-field="link_label_i18n">{link}</span>
          <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-3xl" />
        </StoreLink>
      )}
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "outfit_scene",
  category: "story",
  name: { en: "The outfit, worn", ar: "الطقم ملبوس" },
  description: {
    en: "One big photo of an outfit being worn, with the products in it and their total.",
    ar: "صورة كبيرة لطقم ملبوس، ويّاها القطع اللي بالصورة ومجموعها.",
  },
  thumbnail: "/sections/outfit_scene.svg",
  valid_on: ["home", "category", "about"],
  schema,
  defaultProps,
  picks: picksFrom("worn_product_ids"),
  render: OutfitSceneRender,
};

registerSection(definition);
export default definition;
