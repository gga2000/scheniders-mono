// =====================================================================
// Section — light_spots
// =====================================================================
// «وين تخليها؟»: the wall in three lights. The shopper taps where the
// plant will stand (full sun, by the window, shade), the light on the wall
// changes, and the plants that like it lean on the ledge as prints.
//
// Honest by construction: a plant is only put in a light by the merchant,
// or when its own name says what it is. A light with neither is left out,
// unless that would leave no choice: then it only changes the wall, and the
// way to ask about the place stays.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { picksFrom } from "../../../helpers/picked-products";
import { resolveTenantWhatsapp, whatsappDigits } from "../../../helpers/whatsapp";
import { slim } from "../../t3/shared";
import { findFor } from "../find";
import { LightSpotsClient } from "./light_spots.lazy";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  sun_word_i18n: i18nStringSchema,
  sun_product_ids: z.array(z.string()).max(6),
  window_word_i18n: i18nStringSchema,
  window_product_ids: z.array(z.string()).max(6),
  shade_word_i18n: i18nStringSchema,
  shade_product_ids: z.array(z.string()).max(6),
  /** The way to ask, on WhatsApp, about a place none of these fits. */
  button_label_i18n: i18nStringOptional,
  whatsapp_message_i18n: i18nStringOptional,
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "وين تخليها؟", en: "Where will it stand?", ku: "لەکوێ دادەنێیت؟" },
  sun_word_i18n: { ar: "شمس", en: "Sun", ku: "خۆر" },
  sun_product_ids: [],
  window_word_i18n: { ar: "يم الشباك", en: "Window", ku: "پەنجەرە" },
  window_product_ids: [],
  shade_word_i18n: { ar: "ظل", en: "Shade", ku: "سێبەر" },
  shade_product_ids: [],
  button_label_i18n: { ar: "دزلنا صورة المكان", en: "Send us a photo of the spot", ku: "وێنەی شوێنەکە بنێرە" },
  whatsapp_message_i18n: {
    ar: "مرحبا، أدزلكم صورة المكان. شنو يعيش بيه؟",
    en: "Hi, here is a photo of the spot. What would live there?",
    ku: "سڵاو، ئەمە وێنەی شوێنەکەیە. چی لێ دەژی؟",
  },
};

/** Plants everyone puts in the same light, by the names shops write. */
const LIKES = {
  sun: ["ياسمين", "رازقي", "صبير", "كاكتس", "زيتون", "جهنمية", "جوري", "ريحان", "نعناع", "ليمون", "jasmine", "cactus", "olive", "bougainvillea", "basil", "lemon"],
  window: ["مونستيرا", "بوتس", "فيكس", "اوركيد", "كالاثيا", "monstera", "pothos", "ficus", "orchid", "calathea"],
  shade: ["جلد النمر", "سانسيفيريا", "زاميا", "بوتس", "سرخس", "اغلونيما", "snake plant", "sansevieria", "zamia", "pothos", "fern", "aglaonema"],
} as const;
/** Named after a plant, but not one. */
const NOT_PLANTS = ["عطر", "صابون", "بذور", "لتر", "غرام", "soap", "perfume", "seeds"];
/** What a pot of soil for one is called, by its first word. */
const NOT_FIRST = ["تربة", "سماد", "سندانة", "سنادين", "طقم", "زيت", "soil", "fertiliser", "fertilizer", "pot", "pots", "set", "oil"];

function LightSpotsRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const digits = whatsappDigits(resolveTenantWhatsapp(ctx.tenant) ?? "");
  const label = resolveI18n(props.button_label_i18n, locale);
  const spots = (["sun", "window", "shade"] as const).map((id) => {
    const found = findFor(ctx, { ids: props[`${id}_product_ids`], words: LIKES[id], not: NOT_PLANTS, notFirst: NOT_FIRST, limit: 4, least: 1 });
    return { id, word: resolveI18n(props[`${id}_word_i18n`], locale), products: found.sure ? found.products.map(slim) : [] };
  });
  const known = spots.filter((spot) => spot.products.length > 0);
  const ask = digits && label ? { label, href: `https://wa.me/${digits}?text=${encodeURIComponent(resolveI18n(props.whatsapp_message_i18n, locale))}` } : null;
  if (known.length === 0 && !ask) return null;
  return <LightSpotsClient heading={resolveI18n(props.heading_i18n, locale)} spots={known.length > 1 ? known : spots} ask={ask} locale={locale} />;
}

const definition: SectionDefinition<Props> = {
  type: "light_spots",
  category: "products",
  name: { en: "Where will it stand?", ar: "وين تخليها؟" },
  description: {
    en: "A wall in three lights: sun, window, shade. The shopper taps the place and sees the plants that like it.",
    ar: "حايط بثلاث إضاءات: شمس، يم الشباك، ظل. الزبون يختار المكان ويشوف الزرع اللي يحبه.",
  },
  thumbnail: "/sections/light_spots.svg",
  valid_on: ["home", "product", "category"],
  needsFullCatalogue: true,
  schema,
  defaultProps,
  picks: (raw) => ["sun", "window", "shade"].flatMap((id) => picksFrom(`${id}_product_ids`)(raw)),
  render: LightSpotsRender,
};

registerSection(definition);
export default definition;
