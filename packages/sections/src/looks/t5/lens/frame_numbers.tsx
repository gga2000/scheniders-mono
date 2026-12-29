// =====================================================================
// Section — frame_numbers
// =====================================================================
// Every pair of glasses has its size printed inside the arm. The shopper
// reads the first number in the pair they own, sets it here, and sees the
// shop's nearest frames. On a product's page it answers for that pair: the
// same size, wider or narrower than the one they have.
// =====================================================================

import { z } from "zod";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { picksFrom } from "../../../helpers/picked-products";
import { readsRtl } from "../../../helpers/reading";
import { resolveTenantWhatsapp, whatsappDigits } from "../../../helpers/whatsapp";
import { choiceOf, frameNumbers, pickedOrAll } from "../facts";
import { Art, photosOf } from "../scene";
import { StageStyle, StageTitle } from "../stage";
import type { Frame, TempleProps } from "./temple.client";
import { Temple } from "./temple.lazy";

const photo = photosOf("t5_lens");

const CSS = `
.bk-fn{--ground:#e9e7e3;--ink:#15130f;--pick:#fff;--pick-ink:#15130f;--pick-round:18px;--size:clamp(32px,10cqw,44px);--w:max(100cqh,168cqw)}
.bk-fn-arm{position:absolute;top:0;left:calc(var(--w)*-.145);width:var(--w);aspect-ratio:1}
.bk-fn-arm img{width:100%;height:100%;display:block}
.bk-fn-arm p{position:absolute;margin:0;left:37.2%;top:44.4%;translate:0 -50%;rotate:3.6deg;transform-origin:0 50%;display:flex;align-items:center;gap:.24em;direction:ltr;white-space:nowrap;font-family:var(--bk-font-display);color:#f3efe6;font-size:min(var(--w)*.062,(100cqw - var(--w)*.227 - 16px)/5.4);line-height:1;font-weight:500;letter-spacing:.01em}
.bk-fn-arm b{font-weight:700;color:#ffb84d;animation:bk-s5-in .3s cubic-bezier(.2,.8,.2,1)}
.bk-fn-arm i{width:.46em;height:.46em;border:.075em solid currentColor}
.bk-fn-arm span+span{margin-inline-start:.16em}
.bk-fn-said{margin:0;font-family:var(--bk-font-display);font-size:26px;font-weight:700;line-height:1.35;animation:bk-s5-in .35s cubic-bezier(.2,.8,.2,1)}
.bk-fn-ask{justify-self:start;display:inline-flex;align-items:center;min-height:52px;padding:6px 26px;border-radius:26px;background:#fff;color:#15130f;font-size:16px;font-weight:700}
.bk-fn-step{display:flex;align-items:center;justify-content:space-between;direction:ltr;padding:8px;border-radius:36px;background:#15130f;color:#f3efe6}
.bk-fn-step p{margin:0;font-size:16px;font-weight:600}
.bk-fn-step p b{display:inline-block;min-width:1.5em;font-size:22px;font-weight:700;color:#ffb84d;text-align:center}
.bk-fn-step button{width:56px;height:56px;border:0;border-radius:50%;padding:0;background:#f3efe6;color:#15130f;display:grid;place-items:center;cursor:pointer}
.bk-fn-step button:disabled{opacity:.4;cursor:default}
.bk-fn-step svg{width:26px;height:26px;fill:none;stroke:currentColor;stroke-width:3;stroke-linecap:round}
@media (min-width:760px){
.bk-fn{--column:43cqw;--size-wide:min(4.3cqw,9.6cqh);--w:max(100cqw,178.1cqh);--tall:calc(var(--w)*.5615);--up:calc((100cqh - var(--tall))*.15)}
.bk-fn-arm{top:var(--up);left:0;aspect-ratio:2600/1460}
.bk-fn-arm p{left:31.4%;top:34.9%;rotate:3deg;font-size:calc(var(--w)*.06)}
.bk-fn .bk-s5-ui{inset:0 5cqw 0 auto;justify-content:flex-start;padding-top:5cqh}
.bk-fn .bk-s5-foot{position:absolute;top:calc(var(--up) + var(--tall)*.467);bottom:0;right:0;width:min(480px,44cqw);align-content:center}
}
@media (prefers-reduced-motion:reduce){.bk-fn-arm b,.bk-fn-said{animation:none}}
`;

const schema = z.object({
  heading_i18n: i18nStringSchema,
  /** Frames to answer with; every pair with a written lens width when empty. */
  product_ids: z.array(z.string()).max(24),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: {
    ar: "مقاسك مكتوب بذراع نظارتك",
    en: "Your size is inside your old pair",
    ku: "قەبارەکەت لە ناو چاویلکە کۆنەکەتە",
  },
  product_ids: [],
};

const WORDS = {
  number: { ar: "الرقم الأول", en: "First number", ku: "ژمارەی یەکەم" },
  more: { ar: "أكبر", en: "Bigger", ku: "گەورەتر" },
  less: { ar: "أصغر", en: "Smaller", ku: "بچووکتر" },
  ask: { ar: "اسألنا عن مقاسك", en: "Ask us about your size", ku: "دەربارەی قەبارەکەت بپرسە" },
  message: { ar: "مرحبا، نظارتي مكتوب بيها", en: "Hi, my glasses say", ku: "سڵاو، لەسەر چاویلکەکەم نووسراوە" },
  own: { ar: "هاي النظارة", en: "This pair", ku: "ئەم چاویلکەیە" },
  same: { ar: "نفس مقاسك", en: "Your size", ku: "هەمان قەبارەی تۆ" },
  wider: { ar: "أوسع من نظارتك", en: "Wider than yours", ku: "فراوانتر لە هی تۆ" },
  narrower: { ar: "أضيق من نظارتك", en: "Narrower than yours", ku: "تەسکتر لە هی تۆ" },
} as const;

function framesOf(props: Props, ctx: SectionRenderContext, locale: LocaleCode): Frame[] {
  return pickedOrAll(props.product_ids, ctx).flatMap((p) => {
    const lens = frameNumbers(p, locale)?.lens;
    return lens ? [{ ...choiceOf(p, locale), lens }] : [];
  });
}

/** What answers the number: this pair, the nearest frames, or a chat with the shop. */
function answerOf(props: Props, ctx: SectionRenderContext, locale: LocaleCode): TempleProps["answer"] | null {
  const say = (word: keyof typeof WORDS) => resolveI18n(WORDS[word], locale);
  if (ctx.product) {
    const own = frameNumbers(ctx.product, locale);
    return own && { kind: "this", lens: own.lens, own: `${say("own")} ${own.lens}`, same: say("same"), wider: say("wider"), narrower: say("narrower") };
  }
  const frames = framesOf(props, ctx, locale);
  if (frames.length > 0) return { kind: "nearest", frames };
  const digits = whatsappDigits(resolveTenantWhatsapp(ctx.tenant) ?? "");
  return digits ? { kind: "ask", label: say("ask"), chat: `https://wa.me/${digits}?text=`, message: say("message") } : null;
}

function FrameNumbersRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const answer = answerOf(props, ctx, locale);
  if (!answer) return null;
  return (
    <section className="bk-s5 bk-fn">
      <StageStyle />
      <style href="bk-frame-numbers" precedence="bk-sections">
        {CSS}
      </style>
      <Temple
        answer={answer}
        numberLabel={resolveI18n(WORDS.number, locale)}
        moreLabel={resolveI18n(WORDS.more, locale)}
        lessLabel={resolveI18n(WORDS.less, locale)}
        rtl={readsRtl(locale)}
        photo={<Art tall={photo("arm")} wide={photo("arm-wide")} vw={[200, 110]} />}
      >
        <StageTitle text={resolveI18n(props.heading_i18n, locale)} />
      </Temple>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "frame_numbers",
  category: "content",
  name: { en: "Find your glasses size", ar: "مقاس النظارة" },
  description: {
    en: "The shopper sets the number printed inside the glasses they own and sees your nearest frames. It reads the lens width you wrote on each product.",
    ar: "الزبون يحط الرقم المكتوب بذراع نظارته ويشوف أقرب نظاراتك إله. ياخذ عرض العدسة من اللي كاتبه بكل منتج.",
  },
  thumbnail: "/sections/frame_numbers.svg",
  valid_on: ["home", "product", "category"],
  schema,
  defaultProps,
  render: FrameNumbersRender,
  needsProductAttributes: true,
  picks: picksFrom("product_ids"),
};

registerSection(definition);
export default definition;
