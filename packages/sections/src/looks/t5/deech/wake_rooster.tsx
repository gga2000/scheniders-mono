// =====================================================================
// Section — wake_rooster
// =====================================================================
// A rooster asleep before dawn, a watch buckled round his neck. The shopper
// touches him: he wakes up, crows, and the sun rises on the wall.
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
import { Rooster } from "./rooster.lazy";

const photo = photosOf("t5_deech");

// On a phone he fills the screen. On a computer he is turned to face the
// words and stands against the right edge, where his tail leaves the photo;
// the wall beside him takes the colours of the film's own edge, before the
// sun and after it.
const DAWN = "linear-gradient(#b1432f,#b34028,#b73a22,#b2361d,#a92e16)";
const SUN = "linear-gradient(#c45239,#c74f32,#ca4c2d,#c7482a,#bf4023)";
const CSS = `
.bk-wr{--weight:700;--ground:#ae4633;--ink:#fff;--cta:#ffc22e;--cta-ink:#3a1206;--hint:#3a1206d9;--size:min(22cqw,13.2cqh);--size-wide:min(10.4cqw,24cqh);--line:1.08;background:${DAWN}}
.bk-wr .bk-h5-title{padding-bottom:.1em;text-shadow:0 .03em .3em rgb(90 20 4/.35)}
.bk-wr-scene{--h:max(106cqh,177.78cqw);position:absolute;left:50%;top:calc((var(--h) - 106cqh)*-.62);height:var(--h);aspect-ratio:9/16;translate:-50% 0;z-index:1}
.bk-wr-bird{position:absolute;inset:0;transform-origin:50% 100%;animation:bk-wr-breath 3.6s ease-in-out infinite}
.bk-wr-scene[data-touched] .bk-wr-bird{animation:none}
.bk-wr-bird :is(img,video){position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.bk-wr-bird video:not([data-rolling]){visibility:hidden}
.bk-wr-sun{position:absolute;inset:0;background:${SUN};opacity:0;transition:opacity 1.3s ease-in-out}
.bk-wr-sun[data-up]{opacity:1}
.bk-wr .bk-h5-melt{background:linear-gradient(var(--bk-secondary),transparent)}
.bk-wr-touch{position:absolute;z-index:2;inset:0;padding:0;border:0;background:none;cursor:pointer;touch-action:manipulation}
.bk-wr-touch:focus-visible{outline-offset:-6px!important}
.bk-wr-hint svg{width:24px!important;height:24px!important;stroke-width:1.9!important}
.bk-h5 .bk-wr-hint[data-off]{opacity:0}
@container (max-height:640px) and (max-width:759px){.bk-wr .bk-h5-title{--size:min(17.2cqw,13.2cqh)}}
@keyframes bk-wr-breath{50%{scale:1.006 1.012}}
@media (min-width:760px){
.bk-wr-scene{--h:min(86cqw,168cqh);left:auto;right:0;top:calc(var(--h)*-.2);translate:none;transform:scaleX(-1);-webkit-mask:linear-gradient(270deg,transparent,#000 26%);mask:linear-gradient(270deg,transparent,#000 26%)}
}
@media (prefers-reduced-motion:reduce){.bk-wr-bird{animation:none}.bk-wr-sun{transition:none}}
`;

const schema = z.object({
  heading_i18n: i18nStringSchema,
  /** Takes the place of the title when he is awake. */
  done_heading_i18n: i18nStringSchema,
  button_label_i18n: i18nStringOptional,
  button_href: urlString,
  /** A photo of the merchant's own instead of the rooster. */
  image_url: urlString.optional(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "صحّي الديچ", en: "Wake the rooster", ku: "کەڵەشێرەکە هەستێنە" },
  done_heading_i18n: { ar: "صباح الخير", en: "Good morning", ku: "بەیانیت باش" },
  button_label_i18n: { ar: "شوف الساعات", en: "See the watches", ku: "کاتژمێرەکان ببینە" },
  button_href: "/products",
};

const HINT = { ar: "دوس عليه", en: "Tap him", ku: "دەستی لێ بدە" };

function WakeRoosterRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const words = {
    heading: resolveI18n(props.heading_i18n, locale),
    cta: resolveI18n(props.button_label_i18n, locale),
    href: props.button_href,
    rtl: readsRtl(locale),
  };
  const style = (
    <style href="bk-wake-rooster" precedence="bk-sections">
      {CSS}
    </style>
  );
  const own = ownPhoto(props.image_url);
  if (own) {
    return (
      <>
        {style}
        <OwnPhotoHero {...words} image={own} className="bk-wr" />
      </>
    );
  }
  return (
    <section className="bk-h5 bk-wr" {...titleProps(words.heading)}>
      <HeroStyle />
      {style}
      <Rooster
        {...words}
        doneHeading={resolveI18n(props.done_heading_i18n, locale) || words.heading}
        wakeLabel={words.heading}
        hint={resolveI18n(HINT, locale)}
        film={photo("wake").replace(/webp$/, "mp4")}
        melt={<Melt />}
        asleep={<Scene tall={photo("asleep")} vw={[115, 48]} eager />}
      />
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "wake_rooster",
  category: "hero",
  name: { en: "Wake the rooster", ar: "صحّي الديچ" },
  description: {
    en: "A rooster asleep in a watch. The shopper taps him: he wakes up, crows, and the second title appears. Put a photo of your own to use that instead.",
    ar: "ديچ نايم ولابس ساعة. الزبون يدوس عليه، يصحى ويصيح، ويطلع العنوان الثاني. إذا تحط صورة من عندك تطلع بداله.",
  },
  thumbnail: "/sections/wake_rooster.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: WakeRoosterRender,
};

registerSection(definition);
export default definition;
