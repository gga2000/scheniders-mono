// =====================================================================
// Section — how_long
// =====================================================================
// «شكد تدوم؟»: a dark living room. The shopper taps the fan, the router, the
// lamp, the screen, the fridge: each one lights up where it stands, and the
// batteries under the room say how long they would keep all that going. A
// battery too small for it says so. The numbers come from watts the shop can
// change, and are called an estimate.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { pickedProducts, picksFrom } from "../../../helpers/picked-products";
import { slim, type SlimProduct } from "../../t3/shared";
import { findFor } from "../../t6/find";
import { HowLongClient } from "./how_long.lazy";
import { sameSize } from "./sizes";

export const DEVICES = ["fan", "router", "lamp", "tv", "fridge"] as const;
export type Device = (typeof DEVICES)[number];
const KINDS = ["bank", "station", "battery"] as const;

const schema = z.object({
  heading_i18n: i18nStringSchema,
  body_i18n: i18nStringOptional,
  devices: z
    .array(z.object({ device: z.enum(DEVICES), name_i18n: i18nStringSchema, watts: z.number().int().min(1).max(3000) }))
    .min(2)
    .max(DEVICES.length),
  batteries: z
    .array(
      z.object({
        /** The words that find its product. */
        kind: z.enum(KINDS),
        name_i18n: i18nStringSchema,
        /** Energy in watt-hours, and the most it feeds at once in watts. */
        wh: z.number().int().min(1).max(50000),
        max_watts: z.number().int().min(1).max(20000),
        product_ids: z.array(z.string()).max(6),
      }),
    )
    .min(1)
    .max(3),
  note_i18n: i18nStringOptional,
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شكد تدوم؟", en: "How long will it last?", ku: "چەند دەمێنێتەوە؟" },
  body_i18n: { ar: "اضغط على اللي تريده يشتغل.", en: "Tap what you want to run.", ku: "دەست لەوە بدە کە دەتەوێت کار بکات." },
  devices: [
    { device: "tv", name_i18n: { ar: "التلفزيون", en: "TV", ku: "تەلەڤزیۆن" }, watts: 90 },
    { device: "fan", name_i18n: { ar: "البنكة", en: "Fan", ku: "پانکە" }, watts: 50 },
    { device: "router", name_i18n: { ar: "الراوتر", en: "Router", ku: "ڕاوتەر" }, watts: 10 },
    { device: "lamp", name_i18n: { ar: "اللايت", en: "Lamp", ku: "چرا" }, watts: 9 },
    { device: "fridge", name_i18n: { ar: "الثلاجة", en: "Fridge", ku: "سارکەرەوە" }, watts: 130 },
  ],
  batteries: [
    { kind: "bank", name_i18n: { ar: "باور بانك 20 ألف", en: "20,000 mAh power bank", ku: "پاوەر بانک 20 هەزار" }, wh: 74, max_watts: 20, product_ids: [] },
    { kind: "station", name_i18n: { ar: "محطة 500 واط", en: "500 W power station", ku: "وێستگەی 500 وات" }, wh: 512, max_watts: 500, product_ids: [] },
    { kind: "battery", name_i18n: { ar: "إنفرتر وبطارية 100 أمبير", en: "Inverter and 100 Ah battery", ku: "ئینڤێرتەر و پاتری 100 ئەمپێر" }, wh: 1280, max_watts: 1000, product_ids: [] },
  ],
  note_i18n: { ar: "حساب تقريبي، ويختلف حسب واط أجهزتك.", en: "An estimate. It depends on your own devices.", ku: "ژمارەیەکی نزیکەییە." },
};

const WORDS: Record<(typeof KINDS)[number], readonly string[]> = {
  bank: ["باور بانك", "باوربانك", "باور بنك", "power bank", "powerbank"],
  station: ["محطة طاقة", "محطة", "power station", "ecoflow", "jackery", "bluetti"],
  battery: ["انفرتر", "إنفرتر", "ليثيوم", "بطارية", "inverter", "lithium", "battery"],
};

/** The product a battery is: the merchant's pick, else one of its kind whose
 *  name states the same size, or the hours said would not be its hours. */
function productOf({ kind, name_i18n, product_ids }: Props["batteries"][number], ctx: SectionRenderContext): SlimProduct | null {
  const words = Object.values(name_i18n).filter((name) => typeof name === "string");
  const same = findFor(ctx, { ids: [], words: WORDS[kind], limit: ctx.products.length, least: 1 });
  const found = pickedProducts(product_ids, ctx)[0] ?? (same.sure ? same.products.find((p) => words.some((name) => sameSize(p.name, name))) : undefined);
  return found ? slim(found) : null;
}

function HowLongRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  return (
    <HowLongClient
      heading={resolveI18n(props.heading_i18n, locale)}
      body={resolveI18n(props.body_i18n, locale)}
      note={resolveI18n(props.note_i18n, locale)}
      devices={props.devices.map((d) => ({ device: d.device, name: resolveI18n(d.name_i18n, locale), watts: d.watts }))}
      batteries={props.batteries.map((b) => ({ name: resolveI18n(b.name_i18n, locale), wh: b.wh, max_watts: b.max_watts, product: productOf(b, ctx) }))}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "how_long",
  category: "content",
  name: { en: "How long will it last", ar: "شكد تدوم" },
  description: {
    en: "A dark room the shopper lights up piece by piece, and your batteries say how many hours each would last.",
    ar: "غرفة ظلمة الزبون يشغّل أجهزتها وحدة وحدة، وبطارياتك تگله شكد ساعة تدوم كل وحدة.",
  },
  thumbnail: "/sections/how_long.svg",
  valid_on: ["home", "category", "about", "faq"],
  schema,
  defaultProps,
  picks: picksFrom("batteries", "product_ids"),
  render: HowLongRender,
};

registerSection(definition);
export default definition;
