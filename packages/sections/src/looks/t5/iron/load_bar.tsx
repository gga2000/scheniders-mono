// =====================================================================
// Section — load_bar
// =====================================================================
// How much can you lift? An empty bar loads itself with chalky plates while
// the number behind it climbs. Then plus and minus belong to the shopper,
// and what is on the bar goes to the cart in one tap: the bar and a pair of
// each plate, at the shop's own weights and prices.
// =====================================================================

import { z } from "zod";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema, urlString } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import { pickedProducts, picksFrom } from "../../../helpers/picked-products";
import { readsRtl } from "../../../helpers/reading";
import { toTile, type ProductTile } from "../../t4/shell/product-tile";
import { isCalled, KILO, kilosOf, pickedOrAll } from "../facts";
import { titleProps } from "../../t4/shell/title";
import { HeroStyle, Melt, OwnPhotoHero } from "../hero";
import { Art, ownPhoto, photosOf } from "../scene";
import type { BarProps } from "./bar.client";
import { Bar } from "./bar.lazy";
import { painted } from "./paint";

const photo = photosOf("t5_iron");

const CSS = `
.bk-lb{--weight:900;--ground:#8a2413;--ink:#fff4ea;--cta:#fff4ea;--cta-ink:#1b0f0b;--round:12px;--size:min(13.4cqw,8.6cqh);--size-wide:min(6.4cqw,14cqh);--line:1.1}
.bk-lb-scene{--h:max(100cqh,177.78cqw);--cut:calc((var(--h) - 100cqh)*.9);position:absolute;left:50%;top:calc(var(--cut)*-1);height:var(--h);aspect-ratio:9/16;translate:-50% 0}
.bk-lb-scene img{position:absolute;inset:0;width:100%;height:100%;display:block}
.bk-lb-wall{position:absolute;left:50%;top:var(--cut);bottom:45.4%;width:100cqw;translate:-50% 0;display:flex;flex-direction:column;align-items:flex-start;padding:min(6cqw,4cqh) 20px 0}
.bk-lb-wall>.bk-h5-title{visibility:hidden}
.bk-lb-room{container:bk-lb-room/size;flex:1;min-height:0;align-self:stretch;margin:min(2.4cqh,16px) -20px 0;display:flex;align-items:flex-end;justify-content:center}
.bk-lb-kilos{position:relative;margin:0;white-space:nowrap;direction:ltr;font-family:Rubik,var(--bk-font-display);font-weight:900;translate:-.02em 0;font-size:min(calc(68cqw*var(--digits)),calc(128cqh - 38px));line-height:.78;letter-spacing:-.04em;color:#fff4ea;font-variant-numeric:lining-nums}
.bk-lb-kilos span{${painted("150cqw auto")}}
.bk-lb-kilos small{position:absolute;bottom:calc(100% + 8px);left:12px;font-size:22px;letter-spacing:0;line-height:1;font-family:var(--bk-font-display)}
.bk-lb-kilos[data-ltr] small{left:auto;right:16px}
@container bk-lb-room (min-aspect-ratio:21/10){
.bk-lb-kilos{font-size:min(calc(54cqw*var(--digits)),128cqh)}
.bk-lb-kilos small{bottom:auto;top:0;left:auto;right:calc(100% + 8px)}
.bk-lb-kilos[data-ltr] small{right:auto;left:calc(100% + 12px)}
}
.bk-lb-shadow,.bk-lb-disc{position:absolute}
.bk-lb-shadow{left:28.646%;top:40.205%;width:71.354%;height:59.795%;opacity:0;transition:opacity .3s .14s}
.bk-lb-shadow[data-on]{opacity:1}
.bk-lb-disc{transform:translate(var(--dx),var(--dy)) scale(1.1);opacity:0;transition:transform .42s cubic-bezier(.45,0,.75,.6),opacity .1s .32s;will-change:transform}
.bk-lb-disc[data-on]{transform:none;opacity:1;transition:transform .42s cubic-bezier(.2,.62,.35,1),opacity .1s}
.bk-lb-disc1{left:20.508%;top:52.668%;width:59.375%;height:43.019%;--dx:74%;--dy:20.5%}
.bk-lb-disc2{left:38.216%;top:58.918%;width:42.839%;height:34.503%;--dx:86%;--dy:21.4%}
.bk-lb-disc3{left:53.32%;top:66.118%;width:26.628%;height:21.784%;--dx:104%;--dy:25.4%}
.bk-lb-scene[data-loaded="1"],.bk-lb-scene[data-loaded="3"]{animation:bk-lb-hit-a .3s .36s}
.bk-lb-scene[data-loaded="2"]{animation:bk-lb-hit-b .3s .36s}
@keyframes bk-lb-hit-a{20%{transform:translate(-3px,4px)}55%{transform:translate(2px,-2px)}}
@keyframes bk-lb-hit-b{20%{transform:translate(-3px,3px)}55%{transform:translate(2px,-1px)}}
.bk-lb-chalk{position:absolute;left:34%;top:62%;width:56%;aspect-ratio:1;border-radius:50%;background:radial-gradient(closest-side,rgb(255 240 228/.55),rgb(255 240 228/.2) 45%,transparent 72%);opacity:0;animation:bk-lb-puff .9s .34s ease-out}
@keyframes bk-lb-puff{0%{opacity:0;transform:scale(.45)}16%{opacity:1}100%{opacity:0;transform:scale(1.5) translateY(-6%)}}
.bk-lb-buy{padding:6px 10px;grid-auto-flow:row;gap:0;font-size:17px;line-height:1.35}
.bk-lb-buy small{font-size:14px;font-weight:600}
.bk-lb-hand{pointer-events:auto;width:56px;height:56px;border:0;border-radius:12px;padding:0;background:#fff4ea;color:#1b0f0b;display:grid;place-items:center;cursor:pointer;transition:opacity .2s,transform .12s}
.bk-lb-hand:active{transform:scale(.94)}
.bk-lb-hand:disabled{opacity:.5;cursor:default}
.bk-lb-hand svg{width:28px;height:28px;fill:none;stroke:currentColor;stroke-width:3.4;stroke-linecap:round}
@media (min-width:760px){
.bk-lb .bk-h5-ui{top:9cqh;bottom:9cqh;justify-content:space-between}
.bk-lb-scene{--h:max(100cqh,56.25cqw);--cut:calc((var(--h) - 100cqh)*.55);left:auto;right:0;aspect-ratio:16/9;translate:none}
.bk-lb-wall{left:42%;right:14%;top:auto;bottom:54%;width:auto;translate:none;display:block;padding:0}
.bk-lb-wall>.bk-h5-title{display:none}
.bk-lb-room{container:none;display:block;margin:0}
.bk-lb-kilos{text-align:center;font-size:min(38cqh,24cqw)}
.bk-lb-kilos span{background-size:58cqw auto}
@media (max-width:1023px){.bk-lb-wall{left:49%;right:7%}}
.bk-lb-kilos small,.bk-lb-kilos[data-ltr] small{left:calc(100% - 7cqw);right:auto;bottom:auto;top:0;font-size:26px}
.bk-lb-shadow{left:67.617%;top:28.646%;width:32.383%;height:71.354%}
.bk-lb-disc1{left:69.298%;top:47.852%;width:21.966%;height:49.674%;--dx:118%;--dy:27.5%}
.bk-lb-disc2{left:73.721%;top:55.599%;width:15.863%;height:36.068%;--dx:150%;--dy:34.7%}
.bk-lb-disc3{left:76.937%;top:59.831%;width:11.842%;height:28.32%;--dx:180%;--dy:40%}
.bk-lb-chalk{left:70%;top:46%;width:22%}
.bk-lb-buy{padding:6px 24px}
}
@media (prefers-reduced-motion:reduce){.bk-lb-scene,.bk-lb-scene .bk-lb-chalk{animation:none}.bk-lb-disc,.bk-lb-disc[data-on],.bk-lb-hand{transition:none}}
`;

const schema = z.object({
  heading_i18n: i18nStringSchema,
  button_label_i18n: i18nStringOptional,
  button_href: urlString,
  /** The bar and its plates; found by name and weight when empty. */
  product_ids: z.array(z.string()).max(4),
  /** A photo of the merchant's own instead of the bar. */
  image_url: urlString.optional(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شكد ترفع؟", en: "How much can you lift?", ku: "چەند هەڵدەگریت؟" },
  button_label_i18n: { ar: "شوف الحديد", en: "See the iron", ku: "ئاسنەکان ببینە" },
  button_href: "/products",
  product_ids: [],
};

const WORDS = {
  add: { ar: "ضيف قرص", en: "Add a plate", ku: "پلێتێک زیاد بکە" },
  remove: { ar: "شيل قرص", en: "Take a plate off", ku: "پلێتێک لاببە" },
  buy: { ar: "ضيفهن للسلة", en: "Add to cart", ku: "بیانخە سەبەتەوە" },
  bought: { ar: "صارن بالسلة", en: "In your cart", ku: "لە سەبەتەکەتن" },
} as const;

/** Our photo has room for this many plates, the biggest first. */
const ROOM = 3;
const USUAL_BAR = 20;
const USUAL_PLATES = [20, 10, 5];

const BAR = /(?:^|\s)(?:ال)?بار(?=\s|$)|\bbar(?:bell)?\b|باڕ/i;
const PLATE = /قرص|قراص|طار[ةه]|طارات|\bplates?\b|\bdis[ck]s?\b|پلێت/i;

/** The shop's own bar and plates, when it sells them by weight. What the
 *  merchant picked by hand is a plate whatever its name, unless it is the bar. */
function ironOf(props: Props, ctx: SectionRenderContext, locale: LocaleCode): Pick<BarProps, "bar" | "plates" | "forSale"> {
  const picked = pickedProducts(props.product_ids, ctx);
  const isBar = (p: Product) => isCalled(p, BAR) && !isCalled(p, PLATE);
  const isPlate = (p: Product) => (picked.length > 0 ? !isBar(p) : isCalled(p, PLATE));
  const iron = (picked.length > 0 ? picked : pickedOrAll([], ctx)).flatMap((p) => {
    const kilos = kilosOf(p, locale);
    return kilos ? [{ kilos, product: p }] : [];
  });
  const plates: { kilos: number; tile: ProductTile }[] = [];
  for (const { kilos, product } of iron.filter((i) => isPlate(i.product)).sort((a, b) => b.kilos - a.kilos)) {
    if (plates.every((plate) => plate.kilos !== kilos)) plates.push({ kilos, tile: toTile(product) });
  }
  const own = plates.slice(0, ROOM);
  const bar = iron.find((i) => isBar(i.product));
  if (own.length === 0) return { bar: bar?.kilos ?? USUAL_BAR, plates: USUAL_PLATES };
  const barTile = bar ? toTile(bar.product) : null;
  // One tap buys a pair of each plate, so every piece has to be there to buy.
  const canBuy = own.every(({ tile }) => tile.left >= 2 && !tile.byVariant) && (!barTile || (barTile.left >= 1 && !barTile.byVariant));
  return {
    bar: bar?.kilos ?? USUAL_BAR,
    plates: own.map(({ kilos }) => kilos),
    forSale: canBuy
      ? {
          bar: barTile,
          plates: own.map(({ tile }) => tile),
          buy: resolveI18n(WORDS.buy, locale),
          bought: resolveI18n(WORDS.bought, locale),
          locale,
        }
      : undefined,
  };
}

function LoadBarRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const words = {
    heading: resolveI18n(props.heading_i18n, locale),
    cta: resolveI18n(props.button_label_i18n, locale),
    href: props.button_href,
    rtl: readsRtl(locale),
  };
  const style = (
    <style href="bk-load-bar" precedence="bk-sections">
      {CSS}
    </style>
  );
  const own = ownPhoto(props.image_url);
  if (own) {
    return (
      <>
        {style}
        <OwnPhotoHero {...words} image={own} className="bk-lb" />
      </>
    );
  }
  return (
    <section className="bk-h5 bk-lb" {...titleProps(words.heading)}>
      <HeroStyle />
      {style}
      <Bar
        {...words}
        {...ironOf(props, ctx, locale)}
        unit={KILO[locale]}
        addLabel={resolveI18n(WORDS.add, locale)}
        removeLabel={resolveI18n(WORDS.remove, locale)}
        base={
          <>
            <Art tall={photo("bar")} wide={photo("bar-wide")} vw={[115, 100]} eager />
            <Melt />
          </>
        }
        shadow={<Art tall={photo("plates-shadow")} wide={photo("plates-shadow-wide")} vw={[82, 33]} />}
        discs={[
          <Art key="1" tall={photo("plate-1")} wide={photo("plate-1-wide")} vw={[69, 22]} />,
          <Art key="2" tall={photo("plate-2")} wide={photo("plate-2-wide")} vw={[50, 16]} />,
          <Art key="3" tall={photo("plate-3")} wide={photo("plate-3-wide")} vw={[31, 12]} />,
        ]}
      />
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "load_bar",
  category: "hero",
  name: { en: "Load the bar", ar: "حمّل البار" },
  description: {
    en: "A bar that fills with plates while the total climbs. If you sell the bar and plates by weight, the shopper buys what is on the bar in one tap.",
    ar: "بار يتحمّل أقراص والوزن يصعد. إذا تبيع البار والأقراص وكاتب وزنهن، الزبون يشتري اللي على البار بضغطة وحدة.",
  },
  thumbnail: "/sections/load_bar.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: LoadBarRender,
  needsProductAttributes: true,
  picks: picksFrom("product_ids"),
};

registerSection(definition);
export default definition;
