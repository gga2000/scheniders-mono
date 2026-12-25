// =====================================================================
// Section — crown_dial
// =====================================================================
// A watch bigger than the screen, on a green wall in the sun, keeping
// Baghdad time with the shop's name on its dial. Pull its crown and the
// hours run; after sunset the wall goes dark and the numerals glow.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema, urlString } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { readsRtl } from "../../../helpers/reading";
import { titleProps } from "../../t4/shell/title";
import { HeroStyle, HeroWords, Melt, OwnPhotoHero } from "../hero";
import { Scene, ownPhoto, photosOf } from "../scene";
import { Watch } from "./watch.lazy";

const photo = photosOf("t5_dial");

/* Places are in percent of the watch photo. It hangs off the left edge on a
   phone and off the right half on a computer. */
const CSS = `
.bk-cd{--night:0;--ground:#0b3527;--ink:#f3efe2;--cta:#f3efe2;--cta-ink:#0b3527;--size:min(11.6cqw,8cqh);--size-wide:min(5.5cqw,13cqh)}
.bk-cd .bk-h5-title{text-shadow:0 1px 18px rgb(3 26 18/.55)}
/* On a short phone a whole sentence stops above the steel of the case. */
@media (max-width:759px) and (max-height:640px){.bk-cd[data-sentence]{--size:6.4cqh}}
.bk-cd-watch{--w:min(113cqw,72cqh);position:absolute;left:35.6cqw;top:58cqh;width:var(--w);aspect-ratio:1536/3656;transform:translate(-46.97%,-51.94%)}
.bk-cd-watch img{display:block}
.bk-cd-photo,.bk-cd-shadow,.bk-cd-hands{position:absolute;inset:0;width:100%;height:100%}
.bk-cd-shadow{transform:translate(6.8%,4%);opacity:.62}
.bk-cd-brand{position:absolute;left:46.97%;top:46.4%;transform:translate(-50%,-50%);white-space:nowrap;font-family:var(--bk-font-display);font-weight:700;font-size:min(calc(var(--w)*.052),calc(var(--w)*.4/var(--n)));line-height:1.5;color:#eef3ea;text-shadow:0 1px 1px rgb(0 0 0/.5)}
.bk-cd-cast{filter:blur(3px);opacity:.5}
.bk-cd-seconds{position:absolute;left:46.97%;top:51.94%;width:73.7%;aspect-ratio:1;translate:-50% -50%;animation:bk-cd-run 60s linear infinite;will-change:transform}
.bk-cd-seconds line{stroke:#f3efe2;stroke-width:7}.bk-cd-seconds circle{fill:#dfe5e2}.bk-cd-seconds .bk-cd-pin{fill:#5b6562}
.bk-cd-watch[data-held] .bk-cd-seconds{animation-play-state:paused}
@keyframes bk-cd-run{to{transform:rotate(360deg)}}
.bk-cd-night{position:absolute;inset:-100cqh -200cqw;background:#010b07;opacity:calc(var(--night)*.74);pointer-events:none}
.bk-cd-lume{position:absolute;left:9.44%;top:36.19%;width:75%;height:auto;opacity:var(--night)}
.bk-cd-lit{opacity:var(--night);fill:#d2ffe6;filter:drop-shadow(0 0 5px #8dffb8)}
.bk-cd-crown{position:absolute;left:91.2%;top:51.94%;width:max(84px,17%);height:max(140px,16%);translate:-24px -50%;touch-action:none;cursor:ns-resize;border-radius:12px}
.bk-cd-knob{position:absolute;left:24px;top:50%;width:calc(var(--w)*.088);translate:0 -50%;filter:drop-shadow(8px 10px 6px rgb(0 10 6/.6))}
.bk-cd-knob img{width:100%;height:auto}
.bk-cd-ridges{position:absolute;inset:3% 35% 3% 14.4%;overflow:hidden}
.bk-cd-ridges img{position:absolute;left:-28.46%;top:-3.19%;width:197.6%;max-width:none}
.bk-cd-hint{position:absolute;left:24px;top:calc(50% + var(--w)*.1);display:flex;flex-direction:column;align-items:center;gap:6px;translate:calc(var(--w)*.044 - 50%) 0;width:max-content;max-width:4.4rem;text-align:center;text-wrap:balance;font-size:14px;line-height:1.35;font-weight:700;transition:opacity .4s}
.bk-cd-hint svg{width:14px;height:32px;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round;animation:bk-cd-nudge 1.8s ease-in-out infinite}
@keyframes bk-cd-nudge{50%{transform:translateY(-5px)}}
.bk-cd[data-played] .bk-cd-hint{opacity:0}
@media (min-width:760px){.bk-cd-watch{--w:min(46cqw,92cqh);left:72.5cqw;top:52cqh}.bk-cd-hint{font-size:15px}}
/* A seconds hand that may not run rests clear of the shop's name. */
@media (prefers-reduced-motion:reduce){.bk-cd-seconds,.bk-cd-hint svg{animation:none}.bk-cd-seconds{rotate:216deg}}
`;

const schema = z.object({
  heading_i18n: i18nStringSchema,
  button_label_i18n: i18nStringOptional,
  button_href: urlString,
  /** Printed on the dial; the shop's own name when empty. */
  dial_name_i18n: i18nStringOptional,
  /** After sunset in Baghdad the scene goes dark and the numerals glow. */
  glow_at_night: z.boolean(),
  /** A photo of the merchant's own instead of the watch. */
  image_url: urlString.optional(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "الدقيقة صناعة عراقية", en: "Iraq made the minute", ku: "خولەک لە عێراق دروستکراوە" },
  button_label_i18n: { ar: "شوف الساعات", en: "See the watches", ku: "کاتژمێرەکان ببینە" },
  button_href: "/products",
  glow_at_night: true,
};

const CROWN = { ar: "دوّر التاج", en: "Turn the crown", ku: "تاجەکە بسوڕێنە" };

/** A shop name with a tail («دقّة | ساعات») keeps its first part on the dial. */
const shortName = (name: string) => name.split(/[|·•—–-]/)[0]?.trim() || name;

function CrownDialRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const words = {
    heading: resolveI18n(props.heading_i18n, locale),
    cta: resolveI18n(props.button_label_i18n, locale),
    href: props.button_href,
    rtl: readsRtl(locale),
  };
  const style = (
    <style href="bk-crown-dial" precedence="bk-sections">
      {CSS}
    </style>
  );
  const own = ownPhoto(props.image_url);
  if (own) {
    return (
      <>
        {style}
        <OwnPhotoHero {...words} image={own} className="bk-cd" />
      </>
    );
  }
  const crown = resolveI18n(CROWN, locale);
  return (
    <section className="bk-h5 bk-cd" data-crown-dial="" {...titleProps(words.heading)}>
      <HeroStyle />
      {style}
      <Scene tall={photo("wall")} wide={photo("wall-wide")} vw={[115, 100]} eager />
      <Melt />
      <Watch
        brand={resolveI18n(props.dial_name_i18n, locale).trim() || shortName(ctx.tenant.business_name)}
        crownLabel={crown}
        hint={crown}
        glow={props.glow_at_night}
        art={{ watch: photo("watch"), shadow: photo("watch-shadow"), lume: photo("lume"), crown: photo("crown") }}
      />
      <HeroWords {...words} />
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "crown_dial",
  category: "hero",
  name: { en: "Watch that tells the time", ar: "الساعة الشغّالة" },
  description: {
    en: "A big watch with your shop's name on its dial, showing the time in Baghdad. Turning the crown runs the hours, and at night the numerals glow.",
    ar: "ساعة كبيرة اسم متجرك على مينائها وتمشي على توقيت بغداد. تدوير التاج يركّض الوقت، وبالليل أرقامها تضوي.",
  },
  thumbnail: "/sections/crown_dial.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: CrownDialRender,
};

registerSection(definition);
export default definition;
