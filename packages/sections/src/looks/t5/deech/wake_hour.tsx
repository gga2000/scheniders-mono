// =====================================================================
// Section — wake_hour
// =====================================================================
// «When do you get up?» The shopper slides a yolk across the morning: night,
// sunrise, a rooster who has given up on you, and noon in sunglasses. Each
// hour brings two watches of the shop.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import { pickedProducts, picksFrom } from "../../../helpers/picked-products";
import { readsRtl } from "../../../helpers/reading";
import { choiceOf, isKind, pickedOrAll } from "../facts";
import { photosOf } from "../scene";
import { StageStyle, StageTitle } from "../stage";
import { Hour } from "./hour.lazy";

const photo = photosOf("t5_deech");

const CSS = `
.bk-wh{--weight:700;--ground:#33324f;--ink:#fff;--size:clamp(24px,7.4cqw,32px);--size-wide:min(3.2cqw,7cqh);--top:min(26px,3.4cqh);--word:min(15.5cqw,8.6cqh);--word-wide:min(7.6cqw,17cqh);--word-line:1.4;--pick:#fff6e6;--pick-ink:#3a1206;--pick-round:20px}
.bk-wh-day{position:absolute;inset:0;transition:color .4s}
.bk-wh-day[data-noon]{color:#3a1206}
.bk-wh-photo{position:absolute;inset:0}
.bk-wh-photo img{object-position:50% 12%}
.bk-wh-sky{position:relative;height:64px;border-radius:32px;background:linear-gradient(90deg,#3b3a66,#a93a37 26%,#d64a1f 48%,#ee7a35 74%,#ffb65c);box-shadow:inset 0 0 0 2px rgb(255 255 255/.4)}
.bk-wh-hours{position:absolute;inset:0 41px;display:flex;justify-content:space-between;align-items:center;direction:ltr;color:#fff;font-size:17px;font-weight:700}
.bk-wh-hours>span{width:0;display:flex;justify-content:center}
.bk-wh-hours>span:last-child{color:#3a1206}
.bk-wh .bk-s5-range{position:absolute;inset:0;height:100%;opacity:0;touch-action:pan-y}
.bk-wh .bk-s5-range::-webkit-slider-thumb{-webkit-appearance:none;width:82px;height:64px}
.bk-wh .bk-s5-range::-moz-range-thumb{width:82px;height:64px;border:0}
.bk-wh-egg{position:absolute;left:calc((100% - 82px)*var(--at));top:-9px;width:82px;height:82px;pointer-events:none;display:grid;place-items:center;border-radius:54% 46% 58% 42%/47% 56% 44% 53%;background:radial-gradient(circle at 38% 32%,#fff,#f7efe2 78%,#e9dcc8);box-shadow:0 5px 14px rgb(40 8 0/.45);rotate:calc(var(--at)*200deg)}
.bk-wh-egg b{display:grid;place-items:center;width:60px;height:60px;border-radius:50%;background:radial-gradient(circle at 36% 30%,#ffe487 4%,#ffc22e 34%,#f9a314 86%);color:#3a1206;font-size:19px;font-weight:800;line-height:1;direction:ltr;rotate:calc(var(--at)*-200deg);box-shadow:0 2px 5px rgb(150 70 0/.35)}
.bk-wh .bk-s5-range:focus-visible+.bk-wh-egg{outline:3px solid currentColor;outline-offset:3px}
@media (min-width:760px){.bk-wh-photo img{object-position:100% 50%}.bk-wh-hours{font-size:18px}}
@media (prefers-reduced-motion:reduce){.bk-wh-day{transition:none}}
`;

const HOURS = ["dawn", "morning", "late_morning", "noon"] as const;
type WakingHour = (typeof HOURS)[number];

/** What the clock says at each of them. */
const CLOCK: Record<WakingHour, number> = { dawn: 5, morning: 7, late_morning: 10, noon: 12 };

const schema = z.object({
  heading_i18n: i18nStringSchema,
  /** Which watch goes with which hour; chosen by its kind when empty. */
  picks: z.array(z.object({ product_id: z.string(), hour: z.enum(HOURS) })).max(8),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شوكت تگعد؟", en: "When do you get up?", ku: "کەی هەڵدەستیت؟" },
  picks: [],
};

const SLIDER = { ar: "وقت الگعدة", en: "Waking time", ku: "کاتی هەستان" };

const NAMES: Record<WakingHour, { ar: string; en: string; ku: string }> = {
  dawn: { ar: "قبل الديچ", en: "Before the rooster", ku: "پێش کەڵەشێر" },
  morning: { ar: "ويا الديچ", en: "With the rooster", ku: "لەگەڵ کەڵەشێر" },
  late_morning: { ar: "بعد الديچ", en: "After the rooster", ku: "دوای کەڵەشێر" },
  noon: { ar: "شنو ديچ؟", en: "What rooster?", ku: "کام کەڵەشێر؟" },
};

/** The kinds of watch each hour asks for first. */
const KINDS: Record<WakingHour, readonly RegExp[]> = {
  dawn: [/رياض|سبورت|sport|chrono|وەرزش/i, /رقمي|ديجيتال|digital|دیجیتاڵ/i],
  morning: [/كلاسي|classic|کلاسیک/i, /ستيل|steel|ستیل/i],
  late_morning: [/نسائي|نسواني|women|lad(y|ies)|ژنان/i, /فضي|silver|زیو/i],
  noon: [/ذهب|gold|زێڕ/i, /أطفال|جهال|kids|منداڵ/i],
};

/** Two watches for each hour. The hour is a game, so every watch may stand at
 *  any of them: what no kind answers is filled with those not shown yet. */
function watchesFor(props: Props, ctx: SectionRenderContext): Record<WakingHour, Product[]> {
  if (props.picks.length > 0) {
    const at = (hour: WakingHour) => pickedProducts(props.picks.filter((pick) => pick.hour === hour).map((pick) => pick.product_id), ctx);
    return { dawn: at("dawn"), morning: at("morning"), late_morning: at("late_morning"), noon: at("noon") };
  }
  const shelf = pickedOrAll([], ctx);
  const shown = new Set<Product>();
  const show = (watch: Product | undefined) => {
    if (watch) shown.add(watch);
    return watch;
  };
  const found = HOURS.map((hour) => KINDS[hour].map((kind) => show(shelf.find((p) => !shown.has(p) && isKind(p, kind, ctx)))));
  const filled = found.map((pair, i) =>
    pair.map((watch, k) => watch ?? show(shelf.find((p) => !shown.has(p))) ?? shelf[(i * 2 + k) % shelf.length]),
  );
  const at = (i: number) => [...new Set(filled[i])].filter((p): p is Product => p !== undefined);
  return { dawn: at(0), morning: at(1), late_morning: at(2), noon: at(3) };
}

function WakeHourRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const watches = watchesFor(props, ctx);
  return (
    <section className="bk-s5 bk-wh">
      <StageStyle />
      <style href="bk-wake-hour" precedence="bk-sections">
        {CSS}
      </style>
      <Hour
        stops={HOURS.map((hour) => ({
          hour: CLOCK[hour],
          name: resolveI18n(NAMES[hour], locale),
          items: watches[hour].slice(0, 2).map((p) => choiceOf(p, locale)),
          photo: { tall: photo(`hour-${CLOCK[hour]}`), wide: photo(`hour-${CLOCK[hour]}-wide`) },
        }))}
        sliderLabel={resolveI18n(SLIDER, locale)}
        rtl={readsRtl(locale)}
      >
        <StageTitle text={resolveI18n(props.heading_i18n, locale)} />
      </Hour>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "wake_hour",
  category: "content",
  name: { en: "When do you get up", ar: "شوكت تگعد" },
  description: {
    en: "A slider over the morning, from five to noon. The rooster and the sky change with the hour, and each hour shows up to two of your watches.",
    ar: "شريط على ساعات الصبح من الخمسة للظهر. الديچ والسما يتغيرون ويا الوقت، وكل ساعة وياها منتجين من عندك.",
  },
  thumbnail: "/sections/wake_hour.svg",
  valid_on: ["home", "category"],
  schema,
  defaultProps,
  render: WakeHourRender,
  picks: picksFrom("picks", "product_id"),
};

registerSection(definition);
export default definition;
