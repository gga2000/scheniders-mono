// =====================================================================
// Section — who_wants
// =====================================================================
// «Who wants a watch?» Four hands go up, each in its own colour. The shopper
// touches one, it takes the room, and two watches for that person appear.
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
import { Who } from "./who.lazy";

const photo = photosOf("t5_misam");

const CSS = `
.bk-ww{--weight:800;--ground:#014f92;--ink:#fff;--size:min(10.8cqw,46px);--size-wide:min(4.4cqw,10cqh);--top:min(26px,3.6cqh);--pick:#fff;--pick-ink:#1d1a16;--pick-round:6px;--shut:46px}
.bk-ww-room{position:absolute;inset:0}
.bk-ww-row{position:absolute;inset:0;display:flex;touch-action:pan-y}
.bk-ww-strip{position:relative;overflow:hidden;flex:1 1 0;min-width:0;padding:0;border:0;color:#fff;font:inherit;cursor:pointer;touch-action:pan-y;transition:flex-grow .6s cubic-bezier(.3,.9,.25,1)}
.bk-ww-strip[data-strip="0"]{background:#014f92}
.bk-ww-strip[data-strip="1"]{background:#c23048}
.bk-ww-strip[data-strip="2"]{background:#025f36}
.bk-ww-strip[data-strip="3"]{background:#d2842a}
.bk-ww-room[data-open] .bk-ww-strip{flex-grow:.18}
.bk-ww-room[data-open] .bk-ww-strip[aria-pressed=true]{flex-grow:1}
.bk-ww-strip img{position:absolute;left:50%;top:0;height:var(--shot,100%);width:auto;aspect-ratio:9/16;object-fit:cover;translate:-42.5% 0;transition:translate .6s cubic-bezier(.3,.9,.25,1)}
.bk-ww-strip[aria-pressed=true] img{translate:-49% 0}
.bk-ww-strip>span{position:absolute;left:50%;bottom:min(116px,17cqh);translate:-50% 0;width:max-content;max-width:62cqw;font-family:var(--bk-font-display);font-weight:800;font-size:min(8.2cqw,38px);line-height:1.2;text-align:center;text-shadow:0 1px 14px rgb(0 0 0/.35);opacity:0;transition:opacity .2s}
.bk-ww-strip[aria-pressed=true]>span{opacity:1;transition:opacity .35s .25s}
.bk-ww-strip:focus-visible{outline-offset:-6px!important}
.bk-ww .bk-s5-title{text-shadow:0 1px 18px rgb(0 0 0/.28)}
.bk-ww-picks[data-off]{visibility:hidden}
@media (min-width:760px){
.bk-ww{transition:background-color .6s}
.bk-ww:has([data-open="1"]){--ground:#ad2039}
.bk-ww:has([data-open="2"]){--ground:#034d2c}
.bk-ww:has([data-open="3"]){--ground:#ab640f}
.bk-ww-row{left:46cqw;direction:ltr}
.bk-ww-strip{--shot:113%}
.bk-ww-strip img{top:-5%}
.bk-ww-strip>span{bottom:2%;font-size:min(3.6cqw,8cqh);max-width:30cqw}
}
@media (prefers-reduced-motion:reduce){.bk-ww,.bk-ww-strip,.bk-ww-strip img,.bk-ww-strip>span{transition:none!important}}
`;

const PEOPLE = ["you", "her", "father", "brother"] as const;
type Wearer = (typeof PEOPLE)[number];

const schema = z.object({
  heading_i18n: i18nStringSchema,
  /** Which watch is for whom; read off the products when empty. */
  picks: z.array(z.object({ product_id: z.string(), who: z.enum(PEOPLE) })).max(8),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "منو يريد ساعة؟", en: "Who wants a watch?", ku: "کێ کاتژمێری دەوێت؟" },
  picks: [],
};

const SEE_ALL = { ar: "شوف كل الساعات", en: "See all watches", ku: "هەموو کاتژمێرەکان ببینە" };

const NAMES: Record<Wearer, { ar: string; en: string; ku: string }> = {
  you: { ar: "إلك", en: "You", ku: "بۆ خۆت" },
  her: { ar: "إلها", en: "Her", ku: "بۆ ئەو" },
  father: { ar: "لأبوك", en: "Your dad", ku: "بۆ باوکت" },
  brother: { ar: "لأخوك الصغير", en: "Little brother", ku: "بۆ برا بچووکەکەت" },
};

const KINDS: Record<Wearer, RegExp> = {
  you: /رجال|شباب|(?:^|[^a-z])men|پیاو/i,
  her: /نسائ|نسوان|بنات|women|lad(?:y|ies)|ژنان|کچان/i,
  father: /كلاسي|رسمي|classic|dress|کلاسیک/i,
  brother: /أطفال|جهال|ولادي|kids|child|منداڵ/i,
};

/** Two watches for each person: those of their kind, or, where the shop has
 *  none that says so, those that name no one. */
function watchesFor(who: Wearer, props: Props, ctx: SectionRenderContext): Product[] {
  if (props.picks.length > 0) {
    return pickedProducts(props.picks.filter((pick) => pick.who === who).map((pick) => pick.product_id), ctx);
  }
  const shelf = pickedOrAll([], ctx);
  const theirs = shelf.filter((p) => isKind(p, KINDS[who], ctx));
  if (theirs.length > 0) return theirs;
  const anyones = shelf.filter((p) => !PEOPLE.some((other) => isKind(p, KINDS[other], ctx)));
  const from = PEOPLE.indexOf(who) * 2;
  return anyones.length > 0 ? [...new Set([0, 1].map((i) => anyones[(from + i) % anyones.length]))].filter((p) => p !== undefined) : [];
}

function WhoWantsRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  return (
    <section className="bk-s5 bk-ww">
      <StageStyle />
      <style href="bk-who-wants" precedence="bk-sections">
        {CSS}
      </style>
      <Who
        people={PEOPLE.map((who, i) => ({
          name: resolveI18n(NAMES[who], locale),
          photo: photo(`who-${i + 1}`),
          items: watchesFor(who, props, ctx).slice(0, 2).map((p) => choiceOf(p, locale)),
        }))}
        seeAll={resolveI18n(SEE_ALL, locale)}
        rtl={readsRtl(locale)}
      >
        <StageTitle text={resolveI18n(props.heading_i18n, locale)} />
      </Who>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "who_wants",
  category: "content",
  name: { en: "Who wants a watch", ar: "منو يريد ساعة" },
  description: {
    en: "Four hands go up: you, her, your dad and your little brother. The shopper touches one and sees up to two of your watches for that person.",
    ar: "أربع إيدين ترتفع: إلك، إلها، لأبوك ولأخوك الصغير. الزبون يدوس على وحدة ويطلعله منتجين من عندك إلها.",
  },
  thumbnail: "/sections/who_wants.svg",
  valid_on: ["home", "category"],
  schema,
  defaultProps,
  render: WhoWantsRender,
  picks: picksFrom("picks", "product_id"),
};

registerSection(definition);
export default definition;
