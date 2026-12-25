// =====================================================================
// Section — muscle_map
// =====================================================================
// What are you training today? The shopper touches a muscle on an old
// statue, red light falls on it, and the iron that trains it comes forward.
// On a product's page the statue shows which muscles that product trains.
// =====================================================================

import { z } from "zod";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import { readsRtl } from "../../../helpers/reading";
import { choiceOf, isCalled, pickedOrAll } from "../facts";
import { Art, photosOf } from "../scene";
import { StageStyle } from "../stage";
import type { Muscle } from "./muscles.client";
import { Muscles } from "./muscles.lazy";

const photo = photosOf("t5_iron");

const CSS = `
.bk-mm{--ground:#8a2413;--ink:#fff4ea;--weight:900;--size:clamp(30px,9.4cqw,42px);--size-wide:min(3.6cqw,8cqh);--pick:#fff4ea;--pick-ink:#1b0f0b;--pick-round:12px}
.bk-mm-all{position:absolute;inset:0}
.bk-mm-scene{--h:max(106cqh,177.78cqw);position:absolute;left:50%;top:calc((100cqh - var(--h))*.7);height:var(--h);aspect-ratio:1000/1781;translate:-50% 0}
.bk-mm-scene>picture>img{position:absolute;inset:0;width:100%;height:100%;display:block}
.bk-mm-body{position:absolute;left:14.974%;top:42.763%;width:59.896%;height:39.839%}
.bk-mm-lit{position:absolute;inset:0;width:100%;height:100%;opacity:0;mix-blend-mode:multiply;transition:opacity .35s}
.bk-mm-on{opacity:1}
.bk-mm-body button{position:absolute;width:48px;height:48px;translate:-50% -50%;padding:0;border:0;background:none;cursor:pointer}
.bk-mm-body button::before,.bk-mm-body button::after{content:"";position:absolute;inset:13px;border-radius:50%;background:#fff4ea}
.bk-mm-body button::after{animation:bk-mm-ring 2s ease-out infinite}
.bk-mm-body button[aria-pressed=true]::before{inset:9px;box-shadow:0 0 0 7px rgb(255 244 234/.35)}
.bk-mm-body button[aria-pressed=true]::after{animation:none;opacity:0}
@keyframes bk-mm-ring{from{opacity:.7}70%,to{opacity:0;transform:scale(2.3)}}
.bk-mm-name{margin:0;font-family:var(--bk-font-display);font-weight:900;font-size:min(29cqw,19cqh);line-height:1.24;animation:bk-s5-in .4s cubic-bezier(.2,.8,.2,1)}
.bk-mm-all-link{justify-self:start;display:inline-flex;align-items:center;min-height:52px;padding:6px 26px;border-radius:12px;background:#fff4ea;color:#1b0f0b;font-size:16px;font-weight:700}
@media (min-width:760px){
.bk-mm-scene{--h:max(118cqh,56.14cqw);left:auto;right:0;top:calc((100cqh - var(--h))*.6);aspect-ratio:2200/1235;translate:none}
.bk-mm-body{left:57.018%;top:26.042%;width:30.702%;height:57.943%}
.bk-mm-name{font-size:min(14cqw,32cqh)}
}
@media (prefers-reduced-motion:reduce){.bk-mm-name,.bk-mm-body button::after{animation:none}.bk-mm-lit{transition:none}}
`;

const MUSCLES = ["chest", "shoulders", "arms", "belly"] as const;
type MuscleId = (typeof MUSCLES)[number];

const schema = z.object({
  heading_i18n: i18nStringSchema,
  /** Which product trains which muscle; found by name when empty. */
  picks: z.array(z.object({ product_id: z.string(), muscle: z.enum(MUSCLES) })).max(8),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شنو تلعب اليوم؟", en: "What are you training today?", ku: "ئەمڕۆ کام ماسولکە؟" },
  picks: [],
};

const SEE_ALL = { ar: "شوف الكل", en: "See everything", ku: "هەمووی ببینە" };

/** Its name, its words on a product, and where its button stands on the statue. */
const BODY: Record<MuscleId, { name: Record<LocaleCode, string>; trains: RegExp; x: number; y: number }> = {
  chest: { name: { ar: "صدر", en: "Chest", ku: "سینگ" }, trains: /بنچ|بنج|مصطبة|صدر|بار(?=\s|$)|bench|chest|press|barbell|سینگ/i, x: 30, y: 28 },
  shoulders: { name: { ar: "كتف", en: "Shoulders", ku: "شان" }, trains: /دمبل|كتلبل|كتف|dumbbell|kettlebell|shoulder|شان/i, x: 78, y: 11 },
  arms: { name: { ar: "ذراع", en: "Arms", ku: "باڵ" }, trains: /دمبل|بار(?=\s|$)|ذراع|زند|dumbbell|barbell|curl|\barms?\b|باڵ/i, x: 10, y: 45 },
  belly: { name: { ar: "بطن", en: "Abs", ku: "سک" }, trains: /كتلبل|حزام|بطن|عجلة|kettlebell|belt|\babs?\b|core|wheel|سک/i, x: 36, y: 68 },
};

/** The products behind one muscle: the merchant's picks, else those named for it. */
function trainersOf(muscle: MuscleId, props: Props, ctx: SectionRenderContext): Product[] {
  if (props.picks.length > 0) {
    const ids = props.picks.filter((pick) => pick.muscle === muscle).map((pick) => pick.product_id);
    return ids.length > 0 ? ctx.products.filter((p) => ids.includes(p.id)) : [];
  }
  return pickedOrAll([], ctx).filter((p) => isCalled(p, BODY[muscle].trains));
}

function musclesOf(props: Props, ctx: SectionRenderContext, locale: LocaleCode): Muscle[] {
  const own = ctx.product;
  const trained = (id: MuscleId) =>
    !own || (props.picks.length > 0 ? props.picks.some((pick) => pick.product_id === own.id && pick.muscle === id) : isCalled(own, BODY[id].trains));
  return MUSCLES.filter(trained).map((id) => ({
    id,
    name: resolveI18n(BODY[id].name, locale),
    tall: photo(id),
    wide: photo(`${id}-wide`),
    x: BODY[id].x,
    y: BODY[id].y,
    items: own ? [] : trainersOf(id, props, ctx).slice(0, 2).map((p) => choiceOf(p, locale)),
  }));
}

function MuscleMapRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const muscles = musclesOf(props, ctx, locale);
  if (muscles.length === 0) return null;
  return (
    <section className="bk-s5 bk-mm">
      <StageStyle />
      <style href="bk-muscle-map" precedence="bk-sections">
        {CSS}
      </style>
      <Muscles
        muscles={muscles}
        seeAll={ctx.product ? "" : resolveI18n(SEE_ALL, locale)}
        rtl={readsRtl(locale)}
        photo={<Art tall={photo("torso")} wide={photo("torso-wide")} vw={[125, 118]} />}
      >
        <h2 className="bk-s5-title" data-i18n-field="heading_i18n">
          {resolveI18n(props.heading_i18n, locale)}
        </h2>
      </Muscles>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "muscle_map",
  category: "content",
  name: { en: "Pick a muscle", ar: "اختار العضلة" },
  description: {
    en: "A statue whose muscles light up under the finger, each with up to two of your products. On a product's page it shows what that product trains.",
    ar: "تمثال تضوي عضلاته من يلمسها الزبون، وكل عضلة وياها منتجين من عندك. بصفحة المنتج يبيّن شنو يشغّل.",
  },
  thumbnail: "/sections/muscle_map.svg",
  valid_on: ["home", "product", "category"],
  schema,
  defaultProps,
  render: MuscleMapRender,
};

registerSection(definition);
export default definition;
