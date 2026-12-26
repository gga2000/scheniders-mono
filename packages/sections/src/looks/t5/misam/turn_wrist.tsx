// =====================================================================
// Section — turn_wrist
// =====================================================================
// A wrist in one colour, from the wall to the sleeve to the watch. The
// shopper turns it with a finger and it comes back with another watch, and
// everything has changed colour with it.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema, urlString } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { readsRtl } from "../../../helpers/reading";
import { titleProps } from "../../t4/shell/title";
import { HeroStyle, Melt, OwnPhotoHero } from "../hero";
import { Scene, ownPhoto, photosOf } from "../scene";
import { Turn } from "./turn.lazy";

const photo = photosOf("t5_misam");

/** Burgundy, navy, cognac and ivory. */
const WATCHES = [0, 1, 2, 3];
const RESTS = WATCHES.map((i) => photo(`rest-${i}`));
const TURNS = WATCHES.map((i) => photo(`turn-${i}`).replace(/webp$/, "bin"));

// On a phone the film is as high as the scene, so the watch stays clear of the
// button on a short one. On a computer it stands on the right. Its wall runs
// on beside it, in the colours of its own edge.
const CSS = `
.bk-tw{--weight:800;--ground:#6d2a2b;--ink:#fff;--cta:#fff;--cta-ink:#7a1626;--hint:#1d1a16b3;--size:min(15.4cqw,8.6cqh);--size-wide:min(7.6cqw,17cqh);--line:1.16}
.bk-tw-room{position:absolute;inset:0;color:var(--ink);transition:color .3s;--top:var(--bk-secondary)}
.bk-tw-room[data-on="1"]{--cta-ink:#143a78;--top:#35496c}
.bk-tw-room[data-on="2"]{--cta-ink:#93400a;--top:#b36638}
.bk-tw-room[data-on="3"]{--ink:#1d1a16;--cta:#1d1a16;--cta-ink:#fff;--top:#cdbcab}
.bk-tw-film,.bk-tw-wall{--w:57cqh;--h:calc(var(--w)*16/9);position:absolute;top:calc((100cqh - var(--h))*.3);height:var(--h)}
.bk-tw-film{left:50%;width:var(--w);translate:-50% 0;-webkit-mask:linear-gradient(90deg,transparent,#000 5.5%,#000 94.5%,transparent);mask:linear-gradient(90deg,transparent,#000 5.5%,#000 94.5%,transparent)}
.bk-tw-film canvas{position:absolute;inset:0;width:100%;height:100%;opacity:0}
.bk-tw-film canvas[data-live]{opacity:1}
.bk-tw-wall{left:0;width:100%;background:linear-gradient(#764342,#743c3a 20%,#712f30 50%,#692727 80%,#642223)}
.bk-tw .bk-h5-melt{background:linear-gradient(var(--top),transparent)}
.bk-tw-touch{position:absolute;inset:0;padding:0;border:0;background:none;cursor:grab;touch-action:pan-y}
.bk-tw-touch:active{cursor:grabbing}
.bk-tw-touch:focus-visible{outline-offset:-6px!important}
.bk-tw .bk-h5-cta{transition:scale .15s,background-color .3s,color .3s}
.bk-tw-under{display:grid;place-items:center}
.bk-tw-under>*{grid-area:1/1;transition:opacity .4s}
.bk-tw-dots{display:flex;gap:9px;opacity:0}
.bk-tw-dots i{width:9px;height:9px;border-radius:9px;background:currentColor;opacity:.45;transition:width .3s,opacity .3s}
.bk-tw-dots i[data-on]{width:26px;opacity:1}
.bk-tw-under[data-touched] .bk-h5-hint{opacity:0}
.bk-tw-under[data-touched] .bk-tw-dots{opacity:1}
@container (max-height:540px) and (max-width:759px){.bk-tw .bk-h5-hint{display:none}.bk-tw-dots{opacity:1}}
@media (min-width:760px){
.bk-tw-film,.bk-tw-wall{--w:max(47cqw,62cqh);top:calc((100cqh - var(--h))*.55)}
.bk-tw-film{left:auto;right:0;translate:none;-webkit-mask:linear-gradient(90deg,transparent,#000 24%);mask:linear-gradient(90deg,transparent,#000 24%)}
.bk-tw-under{place-items:center start}
}
@media (prefers-reduced-motion:reduce){.bk-tw-room,.bk-tw .bk-h5-cta,.bk-tw-under>*,.bk-tw-dots i{transition:none}}
`;

const schema = z.object({
  heading_i18n: i18nStringSchema,
  button_label_i18n: i18nStringOptional,
  button_href: urlString,
  /** A photo of the merchant's own instead of the wrist. */
  image_url: urlString.optional(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "وحدة ما\u00a0تكفي", en: "One is not enough", ku: "یەک بەس نییە" },
  button_label_i18n: { ar: "اختار ساعتك", en: "Choose your watch", ku: "کاتژمێرەکەت هەڵبژێرە" },
  button_href: "/products",
};

const HINT = { ar: "دير الإيد", en: "Turn the wrist", ku: "دەستەکە بسوڕێنە" };

function TurnWristRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const words = {
    heading: resolveI18n(props.heading_i18n, locale),
    cta: resolveI18n(props.button_label_i18n, locale),
    href: props.button_href,
    rtl: readsRtl(locale),
  };
  const style = (
    <style href="bk-turn-wrist" precedence="bk-sections">
      {CSS}
    </style>
  );
  const own = ownPhoto(props.image_url);
  if (own) {
    return (
      <>
        {style}
        <OwnPhotoHero {...words} image={own} className="bk-tw" />
      </>
    );
  }
  return (
    <section className="bk-h5 bk-tw" {...titleProps(words.heading)}>
      <HeroStyle />
      {style}
      <Turn {...words} hint={resolveI18n(HINT, locale)} rests={RESTS} turns={TURNS} melt={<Melt />} poster={<Scene tall={photo("rest-0")} vw={[115, 47]} eager />} />
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "turn_wrist",
  category: "hero",
  name: { en: "Turn the wrist", ar: "دير الإيد" },
  description: {
    en: "A wrist the shopper turns with a finger. It comes back with another watch, and the wall and the sleeve change colour with it. Put a photo of your own to use that instead.",
    ar: "إيد يديرها الزبون بإصبعه وترجع بساعة ثانية، والحايط والردن يتغير لونهم وياها. إذا تحط صورة من عندك تطلع بداله.",
  },
  thumbnail: "/sections/turn_wrist.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: TurnWristRender,
};

registerSection(definition);
export default definition;
