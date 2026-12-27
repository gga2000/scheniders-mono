// =====================================================================
// Section — drop_watch
// =====================================================================
// A diver's watch over a pool. The shopper carries it and lets go: it falls
// in, the water splashes, and it lies on the tiles, still ticking. The water
// is drawn live, and the title is painted on the floor of the pool.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema, urlString } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { readsRtl } from "../../../helpers/reading";
import { titleProps } from "../../t4/shell/title";
import { HeroStyle, OwnPhotoHero } from "../hero";
import { Scene, ownPhoto, photosOf } from "../scene";
import { Drop } from "./drop.lazy";

const photo = photosOf("t5_ghatsa");

// Only the watch itself keeps the finger; anywhere else the page scrolls.
const CSS = `
.bk-dw{--weight:800;--ground:#2b8b91;--ink:#fff;--cta:#fff;--cta-ink:#064a55;--hint:#04323ad9;--size:min(17cqw,10.4cqh);--size-wide:min(7.6cqw,17cqh);--line:1.28}
.bk-dw .bk-h5-title{text-shadow:0 .02em .2em rgb(0 60 70/.45)}
.bk-dw-poster,.bk-dw-water{position:absolute;inset:0}
.bk-dw-water{touch-action:pan-y}
.bk-dw-water canvas{display:block;width:100%;height:100%;opacity:0;transition:opacity .5s}
.bk-dw-pool[data-live] canvas{opacity:1}
.bk-dw-pool[data-live] .bk-h5-title{opacity:0;transition:opacity .3s .2s}
.bk-dw .bk-h5-say>span{transform:none;transition:none}
.bk-dw-grip{position:absolute;left:0;top:0;width:min(56cqw,34cqh);aspect-ratio:.62;margin:calc(min(56cqw,34cqh)/-1.24) 0 0 calc(min(56cqw,34cqh)/-2);padding:0;border:0;border-radius:99px;background:none;touch-action:none;cursor:grab;rotate:18deg}
.bk-dw-grip:active{cursor:grabbing}
.bk-dw-hint svg{width:22px!important;height:22px!important;stroke-width:2.4!important}
.bk-dw-pool[data-touched] .bk-dw-hint{opacity:0}
@media (min-width:760px){.bk-dw-grip{width:44cqh;margin:-35cqh 0 0 -22cqh}}
@media (prefers-reduced-motion:reduce){.bk-dw-water canvas{transition:none}}
`;

const schema = z.object({
  heading_i18n: i18nStringSchema,
  /** Takes the place of the title when the watch lies on the floor. */
  done_heading_i18n: i18nStringSchema,
  button_label_i18n: i18nStringOptional,
  button_href: urlString,
  /** A photo of the merchant's own instead of the pool. */
  image_url: urlString.optional(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "ما تخاف من المي", en: "Not afraid of water", ku: "لە ئاو ناترسێت" },
  done_heading_i18n: { ar: "بعدها تدگ", en: "Still ticking", ku: "هێشتا لێدەدات" },
  button_label_i18n: { ar: "شوف الساعات", en: "See the watches", ku: "کاتژمێرەکان ببینە" },
  button_href: "/products",
};

const HINT = { ar: "ذبها بالمي", en: "Drop it in", ku: "بیخە ناو ئاو" };

function DropWatchRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const words = {
    heading: resolveI18n(props.heading_i18n, locale),
    cta: resolveI18n(props.button_label_i18n, locale),
    href: props.button_href,
    rtl: readsRtl(locale),
  };
  const style = (
    <style href="bk-drop-watch" precedence="bk-sections">
      {CSS}
    </style>
  );
  const own = ownPhoto(props.image_url);
  if (own) {
    return (
      <>
        {style}
        <OwnPhotoHero {...words} image={own} className="bk-dw" />
      </>
    );
  }
  return (
    <section className="bk-h5 bk-dw" {...titleProps(words.heading)}>
      <HeroStyle />
      {style}
      <Drop
        {...words}
        doneHeading={resolveI18n(props.done_heading_i18n, locale) || words.heading}
        hint={resolveI18n(HINT, locale)}
        photos={{ floor: photo("floor"), floorWide: photo("floor-wide"), watch: photo("diver") }}
        splash={photo("splash").replace(/webp$/, "m4a")}
        poster={<Scene tall={photo("still")} wide={photo("still-wide")} eager />}
      />
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "drop_watch",
  category: "hero",
  name: { en: "Drop it in the water", ar: "ذبها بالمي" },
  description: {
    en: "A diver's watch over a pool of live water. The shopper drops it in: it splashes, sinks and keeps ticking, and the second title appears. Put a photo of your own to use that instead.",
    ar: "ساعة غوص فوگ مسبح بمي حقيقي. الزبون يذبها بالمي، تطرطش وتنزل وتبقى تدگ، ويطلع العنوان الثاني. إذا تحط صورة من عندك تطلع بداله.",
  },
  thumbnail: "/sections/drop_watch.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: DropWatchRender,
};

registerSection(definition);
export default definition;
