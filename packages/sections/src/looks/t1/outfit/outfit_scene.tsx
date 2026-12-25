// =====================================================================
// Section — outfit_scene
// =====================================================================
// One big photo of the whole outfit worn, beside a flat colour field with
// a very large line. The merchant names the products worn in the photo and
// they are listed with their prices and their sum; until then the field
// holds the line and one plain link, so nothing claims to be in the photo
// that is not. No photo, no section.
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
import { cardName } from "../../../helpers/product-name";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import type { Product } from "../../../types";
import { OutfitStyle } from "./skin";
import { outfitString } from "./strings";

const schema = z.object({
  image_url: z.string().describe("image"),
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

function OutfitSceneRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const image = props.image_url.trim();
  if (!image) return null;
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const heading = resolveI18n(props.heading_i18n, locale);
  const link = resolveI18n(props.link_label_i18n, locale);
  const byId = new Map(ctx.products.map((p) => [p.id, p]));
  const worn = props.worn_product_ids.map((id) => byId.get(id)).filter((p): p is Product => p !== undefined && !p.is_archived);
  return (
    <section data-outfit-scene={worn.length} className={cn("t1o-scene", rtl && "[direction:rtl]")} style={{ "--len": Math.max(4, heading.length) } as CSSProperties}>
      <OutfitStyle />
      <div className="t1o-scene-photo">
        <Image
          src={image}
          alt={heading}
          fill
          sizes="(min-width: 1024px) 59vw, 100vw"
          unoptimized={!isOptimizableImageHost(image)}
          className="object-cover"
          style={{ objectPosition: "50% 22%" }}
        />
      </div>
      <div className="t1o-scene-text">
        {heading && (
          <h2 data-i18n-field="heading_i18n" className="t1o-big font-bk-display">
            {heading}
          </h2>
        )}
        <div className="font-bk-body">
          {worn.map((p) => (
            <StoreLink key={p.id} href={`/products/${encodeURIComponent(p.slug ?? p.id)}`} className="t1o-scene-row">
              <span className="relative block size-14 shrink-0">
                {p.image_url && (
                  <Image src={p.image_url} alt="" fill sizes="56px" unoptimized={!isOptimizableImageHost(p.image_url)} className="object-cover" />
                )}
              </span>
              <span data-i18n-field className="min-w-0 flex-1 truncate">
                {cardName(p)}
              </span>
              <bdi className="tabular-nums">{formatPrice(p.price, locale)}</bdi>
            </StoreLink>
          ))}
          {worn.length > 1 && (
            <p className="t1o-scene-row justify-between">
              <span>{outfitString("total", locale)}</span>
              <bdi className="tabular-nums">{formatPrice(worn.reduce((sum, p) => sum + p.price, 0), locale)}</bdi>
            </p>
          )}
          {link && (
            <StoreLink href={props.link_href || "/products"} className="t1o-scene-go">
              <span data-i18n-field="link_label_i18n">{link}</span>
              <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-2xl" />
            </StoreLink>
          )}
        </div>
      </div>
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
  render: OutfitSceneRender,
};

registerSection(definition);
export default definition;
