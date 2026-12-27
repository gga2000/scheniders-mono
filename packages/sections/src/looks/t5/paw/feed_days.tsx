// =====================================================================
// Section — feed_days
// =====================================================================
// How long will the bag last? The shopper picks a bag, says cat or dog and
// slides to its weight; one paw print for each day walks across the scene.
// Bags are the shop's own food with its weight and price, and on a food's
// page only that food. The sum is the usual one for a calm grown animal and
// the section says it is rough: the right amount is printed on the bag.
// =====================================================================

import { z } from "zod";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import { formatPrice } from "../../../helpers/format";
import { cardName } from "../../../helpers/product-name";
import { picksFrom } from "../../../helpers/picked-products";
import { readsRtl } from "../../../helpers/reading";
import { productHref } from "../../t3/shared";
import { isCalled, KILO, pickedOrAll, weightsOf } from "../facts";
import { Scene, photosOf } from "../scene";
import { StageStyle, StageTitle } from "../stage";
import type { Bag, Eater } from "./walk.client";
import { Walk } from "./walk.lazy";

const photo = photosOf("t5_paw");

const CSS = `
.bk-fd{--ground:#4e2aa8;--ink:#fff;--size:clamp(30px,9.4cqw,40px);--size-wide:min(3.8cqw,8.6cqh)}
.bk-fd-ui{gap:8px}
.bk-fd-days{margin:0;color:#ff9a3d;font-family:var(--bk-font-display);font-weight:800;font-size:min(34cqw,17cqh);line-height:1;padding-top:.12em;direction:ltr;display:flex;align-items:baseline;gap:.08em;justify-content:flex-start;font-variant-numeric:tabular-nums}
.bk-fd-days[data-rtl]{flex-direction:row-reverse}
.bk-fd-days small{font-size:.24em;color:#fff}
.bk-fd-walk{position:relative;flex:1;min-height:0;margin:0 -8px}
.bk-fd-walk canvas{position:absolute;inset:0;width:100%;height:100%}
.bk-fd-panel{pointer-events:auto;background:#fff;color:#2c0f66;border-radius:34px;padding:16px 16px 14px;display:grid;gap:12px}
.bk-fd-panel button{border:0;padding:0 12px;min-height:44px;border-radius:24px;background:#eee4ff;color:inherit;font:inherit;font-size:16px;font-weight:700;cursor:pointer;transition:background .2s}
.bk-fd-panel button[aria-pressed=true]{background:#ff9a3d}
.bk-fd-bag{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:44px;margin:-8px 0;font-size:15px;padding:0 6px;white-space:nowrap}
.bk-fd-bag b{overflow:hidden;text-overflow:ellipsis}
.bk-fd-choice{display:flex;gap:8px}
.bk-fd-choice button{flex:1;white-space:nowrap;padding:0 4px}
.bk-fd-line{display:flex;align-items:center;justify-content:space-between;padding-inline-end:8px}
.bk-fd-line>div{display:flex;gap:8px}
.bk-fd-line output{font-size:20px;font-weight:800}
.bk-fd-line output span{font-size:15px;font-weight:500}
.bk-fd-panel p{margin:0;font-size:12.5px;line-height:1.5;padding:0 6px;opacity:.8;font-weight:500}
.bk-fd .bk-s5-range::-webkit-slider-runnable-track{height:14px;border-radius:7px;background:linear-gradient(90deg,#ff9a3d var(--at),#eee4ff 0)}
.bk-fd .bk-s5-range::-webkit-slider-thumb{-webkit-appearance:none;width:38px;height:38px;margin-top:-12px;border-radius:50%;background:#2c0f66}
.bk-fd .bk-s5-range::-moz-range-track{height:14px;border-radius:7px;background:linear-gradient(90deg,#ff9a3d var(--at),#eee4ff 0)}
.bk-fd .bk-s5-range::-moz-range-thumb{width:38px;height:38px;border:0;border-radius:50%;background:#2c0f66}
@media (min-width:760px){
.bk-fd-ui{gap:min(20px,3cqh)}
.bk-fd-days{font-size:min(15cqw,30cqh);line-height:1}
.bk-fd-walk{position:absolute;margin:0;left:calc(100% + 2cqw);top:5cqh;bottom:5cqh;width:54cqw}
.bk-fd-panel{width:min(430px,100%)}
}
@media (prefers-reduced-motion:reduce){.bk-fd-panel button{transition:none}}
`;

const schema = z.object({
  heading_i18n: i18nStringSchema,
  /** The foods to count; every food with a written weight when empty. */
  product_ids: z.array(z.string()).max(12),
  pets: z.enum(["both", "cat", "dog"]),
  note_i18n: i18nStringOptional,
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "الجيس شكد يكفي؟", en: "How long will the bag last?", ku: "کیسەکە چەند بەشی دەکات؟" },
  product_ids: [],
  pets: "both",
  note_i18n: {
    ar: "تقريباً، والمقدار الصحيح مكتوب على الجيس.",
    en: "Roughly. The right amount is printed on the bag.",
    ku: "نزیکەیی. بڕی دروست لەسەر کیسەکە نووسراوە.",
  },
};

const WORDS = {
  day: { ar: "يوم", en: "day", ku: "ڕۆژ" },
  fewDays: { ar: "أيام", en: "days", ku: "ڕۆژ" },
  days: { ar: "يوم", en: "days", ku: "ڕۆژ" },
  bags: { ar: "وزن الجيس", en: "Bag", ku: "کێشی کیسە" },
  eaters: { ar: "منو ياكل؟", en: "Who eats?", ku: "کێ دەخوات؟" },
} as const;

const ANIMALS = [
  {
    id: "cat",
    label: { ar: "بزونة", en: "Cat", ku: "پشیلە" },
    weightLabel: { ar: "وزنها", en: "Weight", ku: "کێشی" },
    called: /بزون|بزاز|قط(?![عن])|\bcats?\b|kitten|پشیل/i,
    from: 1,
    to: 9,
    usual: 4,
    factor: 1.2,
  },
  {
    id: "dog",
    label: { ar: "چلب", en: "Dog", ku: "سەگ" },
    weightLabel: { ar: "وزنه", en: "Weight", ku: "کێشی" },
    called: /چلب|چلاب|كلب|كلاب|جرو|\bdogs?\b|pupp|سەگ/i,
    from: 2,
    to: 50,
    usual: 15,
    factor: 1.6,
  },
] as const;

/** Neither of them: a food for these is left out, unless it also names one
 *  of ours («أكل بزازين بالسمچ»). */
const OTHERS = /سم[چك]|طير|طيور|عصف|بلبل|أرنب|ارنب|أرانب|هامستر|سلحف|\bfish|\bbirds?\b|parrot|rabbit|hamster|turtle|ماسی|باڵندە|کەروێشک/i;

const FOOD = /أكل|اكل|طعام|غذاء|علف|دراي|\bfood\b|kibble|خۆراک|خواردن/i;
const MOST_BAGS = 4;
const COMMON_BAGS: Bag[] = [1, 2, 5, 10].map((kilos) => ({ id: String(kilos), kilos }));

/** One bag for each weight, lightest first. */
function bagsOf(foods: readonly Product[], locale: LocaleCode, linked: boolean): Bag[] {
  const byWeight = new Map<number, Bag>();
  for (const p of foods) {
    for (const { kilos, price } of weightsOf(p, locale)) {
      if (byWeight.has(kilos)) continue;
      const product = linked ? { title: cardName(p), price: formatPrice(price, locale), href: productHref(p) } : {};
      byWeight.set(kilos, { id: `${p.id}-${kilos}`, kilos, ...product });
    }
  }
  return [...byWeight.values()].slice(0, MOST_BAGS).sort((a, b) => a.kilos - b.kilos);
}

/** Each animal with the bags it can eat from. A food that names no animal is
 *  for both. */
function eatersOf(props: Props, ctx: SectionRenderContext, locale: LocaleCode): Eater[] {
  const animals = ANIMALS.filter((a) => props.pets === "both" || props.pets === a.id);
  const own = ctx.product ? [ctx.product] : pickedOrAll(props.product_ids, ctx);
  const foods = props.product_ids.length > 0 && !ctx.product ? own : own.filter((p) => isCalled(p, FOOD));
  const forAny = (p: Product) => !isCalled(p, OTHERS) && !ANIMALS.some((a) => isCalled(p, a.called));
  const withBags = animals.map(({ called, label, weightLabel, ...animal }): Eater => ({
    ...animal,
    label: resolveI18n(label, locale),
    weightLabel: resolveI18n(weightLabel, locale),
    bags: bagsOf(foods.filter((p) => forAny(p) || isCalled(p, called)), locale, !ctx.product),
  }));
  const fed = withBags.filter((eater) => eater.bags.length > 0);
  return fed.length > 0 || ctx.product ? fed : withBags.map((eater) => ({ ...eater, bags: COMMON_BAGS }));
}

function FeedDaysRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const eaters = eatersOf(props, ctx, locale);
  if (eaters.length === 0) return null;
  return (
    <section className="bk-s5 bk-fd">
      <StageStyle />
      <style href="bk-feed-days" precedence="bk-sections">
        {CSS}
      </style>
      <Scene tall={photo("violet")} vw={[115, 100]} />
      <Walk
        eaters={eaters}
        paw={photo("print")}
        day={{ one: resolveI18n(WORDS.day, locale), few: resolveI18n(WORDS.fewDays, locale), many: resolveI18n(WORDS.days, locale) }}
        kilo={KILO[locale]}
        note={resolveI18n(props.note_i18n, locale)}
        bagsLabel={resolveI18n(WORDS.bags, locale)}
        eatersLabel={resolveI18n(WORDS.eaters, locale)}
        rtl={readsRtl(locale)}
      >
        <StageTitle text={resolveI18n(props.heading_i18n, locale)} />
      </Walk>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "feed_days",
  category: "content",
  name: { en: "How long the bag lasts", ar: "الجيس شكد يكفي" },
  description: {
    en: "The shopper picks a bag and their pet's weight and sees how many days it lasts, one paw print a day. It reads the weight you wrote on each food.",
    ar: "الزبون يختار الجيس ووزن حيوانه ويشوف كم يوم يكفي، كل يوم بطبعة رجل. ياخذ الوزن من اللي كاتبه بكل أكل.",
  },
  thumbnail: "/sections/feed_days.svg",
  valid_on: ["home", "product", "category"],
  schema,
  defaultProps,
  render: FeedDaysRender,
  needsProductAttributes: true,
  picks: picksFrom("product_ids"),
};

registerSection(definition);
export default definition;
