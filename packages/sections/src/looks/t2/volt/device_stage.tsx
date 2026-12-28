// =====================================================================
// Section — device_stage
// =====================================================================
// One device fills the opening tile, cropped close, with the line set as
// large as the screen allows and a dark readout under it: the device's own
// numbers and its price. A swipe brings the next device. Slides are real
// products (picked by the merchant, or the first ones in stock); the
// opening photo can be the shop's own. Its flashlight goes on with a tap: the
// room turns dark and the light follows the finger.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { formatPriceParts } from "../../../helpers/format";
import { pickedProducts, picksFrom } from "../../../helpers/picked-products";
import { productHref, productSpecs, showable, shownName, starterPhoto } from "../kit";
import { VOLT_ID } from "../ids";
import type { StageSlide } from "./device_stage.client";
import { DeviceStageClient } from "./device_stage.lazy";
import { Paint } from "../paint";
import { VOLT_PARTS } from "./css";
import { firstDetails, inShopOrder } from "./first-details";
import { READOUT_HOLDS } from "./readout";

const schema = z.object({
  headline_i18n: i18nStringOptional,
  /** The opening photo; empty = the first device's own photo. */
  image_url: z.string().describe("image"),
  cta_label_i18n: i18nStringOptional,
  /** The devices on the stage, in order; empty = the first in stock. */
  product_ids: z.array(z.string()).max(5),
  /** How many devices when none are picked. */
  slide_count: z.number().int().min(1).max(5),
  attribute_keys: firstDetails,
  /** A flashlight the shopper can switch on over the opening photo. On unless turned off. */
  torch: z.boolean().optional().catch(undefined),
});
export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  headline_i18n: { ar: "الجديد وصل", en: "The new one is here", ku: "نوێیەکە گەیشت" },
  image_url: "",
  cta_label_i18n: { ar: "شوفه", en: "See it", ku: "ببینە" },
  product_ids: [],
  slide_count: 4,
  attribute_keys: [],
  torch: true,
};

function DeviceStage({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { locale } = ctx.runtime;
  const picked = pickedProducts(props.product_ids, ctx);
  const devices = (picked.length > 0 ? picked.filter((p) => p.image_url) : showable(ctx.products)).slice(0, picked.length > 0 ? 5 : props.slide_count);
  if (devices.length === 0) return null;
  const own = props.image_url.trim();
  const opening = own || starterPhoto(ctx.products, VOLT_ID);
  const headline = resolveI18n(props.headline_i18n, locale).trim();
  const slides = devices.map((p, i): StageSlide => {
    const price = formatPriceParts(p.price, locale);
    const written = i === 0 && headline !== "";
    const ours = (photo: string) => (i === 0 && !own ? starterPhoto(ctx.products, VOLT_ID, photo) : "");
    return {
      id: p.id,
      title: written ? headline : shownName(p),
      written,
      name: shownName(p),
      image: i === 0 && opening ? opening : (p.image_url ?? ""),
      scene: i === 0 && opening !== "",
      // The same photo at night, with the phone's own flash on, and what its light shows of the inside.
      night: ours("hero-on"),
      inside: ours("hero-in"),
      href: productHref(p),
      amount: price.amount,
      currency: price.currency,
      specs: inShopOrder(productSpecs(p, locale), props.attribute_keys)
        .slice(0, READOUT_HOLDS)
        .map(({ label, value }) => ({ label, value })),
    };
  });
  return (
    <>
      <Paint look="volt" css={VOLT_PARTS} />
      <DeviceStageClient slides={slides} cta={resolveI18n(props.cta_label_i18n, locale)} torch={props.torch !== false} locale={locale} />
    </>
  );
}

const definition: SectionDefinition<Props> = {
  type: "device_stage",
  category: "hero",
  name: { en: "Device stage", ar: "منصّة الأجهزة" },
  description: {
    en: "One big device at a time with its numbers and price; swipe for the next.",
    ar: "جهاز واحد كبير ويا أرقامه وسعره، واسحب للي بعده.",
  },
  showsWhen: { en: "Needs a product with a photo.", ar: "يحتاج منتج عليه صورة.", at: "products" },
  thumbnail: "/sections/device_stage.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: DeviceStage,
  needsProductAttributes: true,
  picks: picksFrom("product_ids"),
};

registerSection(definition);
export default definition;
