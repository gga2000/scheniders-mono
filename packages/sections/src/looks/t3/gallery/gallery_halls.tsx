// =====================================================================
// Section — gallery_halls
// =====================================================================
// A perfume house as a colonnade. On a phone the shopper walks along it
// with a swipe, one arch after the other, the next one already in sight; on
// a computer all the arches stand side by side and the one under the
// pointer opens. The name is on the wall over the arch, the price and the
// way to take it are on the floor under it.
//
// Our own hall photos already carry the wall, the arch and the light. A
// shop's ordinary photo has none of them and is usually bright, so it gets
// a wall of its own colour and stands lit inside a drawn arch.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, urlString } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { CardBuy, FillPhoto, LookPrice, cardLine, chooseProducts, isLookPhoto, productHref } from "../shared";

const schema = z.object({
  halls: z
    .array(
      z.object({
        product_id: z.string(),
        /** A tall photo for the hall; the product's own when empty. */
        image_url: urlString.optional(),
        /** What it smells of; the product's short line when empty. */
        notes_i18n: i18nStringOptional,
      }),
    )
    .max(5),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  halls: [],
};

/** Garnet, palm, saffron, midnight: the lamp's beam, the wall, its shade. */
const WALLS = [
  ["#b4323c", "#5c0f1a", "#22050a"],
  ["#2f8a68", "#0f4433", "#041a13"],
  ["#d27a22", "#7d3d0d", "#2c1303"],
  ["#4660cf", "#1a2a6e", "#070c28"],
] as const;

const wall = ([beam, lit, shade]: (typeof WALLS)[number]) =>
  `linear-gradient(122deg, ${beam} -12%, transparent 46%), radial-gradient(120% 75% at 34% 26%, ${lit} 0%, ${shade} 100%)`;

const CSS = `
.halls{scroll-snap-type:x mandatory;overscroll-behavior-x:contain}
@supports (animation-timeline:view(inline)){@media (prefers-reduced-motion:no-preference) and (max-width:1023px){
@keyframes hall-pass{from{translate:-7% 0}to{translate:7% 0}}
.hall-photo{inset-inline:-8%;animation:hall-pass linear both;animation-timeline:view(inline)}
}}
@media (min-width:1024px){
.hall{transition:flex-grow 1000ms cubic-bezier(.3,.05,.15,1)}
.halls .hall:is(:hover,:focus-within){flex-grow:1.55}
}
@media (prefers-reduced-motion:reduce){.hall{transition:none}}
`;

function GalleryHallsRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const products = chooseProducts(props.halls.map((h) => h.product_id), ctx, props.halls.length || 4);
  if (products.length === 0) return null;
  return (
    <section
      data-gallery-halls=""
      className={cn(
        "halls hide-scrollbar flex h-[min(100svh-2.25rem,54rem)] min-h-[36rem] overflow-x-auto overflow-y-hidden bg-bk-secondary text-[#fbeee2] lg:h-[min(100svh-2.25rem,62rem)] lg:overflow-hidden",
        rtl && "[direction:rtl]",
      )}
    >
      <style href="bk-gallery-halls" precedence="bk-sections">{CSS}</style>
      {products.map((p, i) => {
        const hall = props.halls.find((h) => h.product_id === p.id);
        const notes = resolveI18n(hall?.notes_i18n, locale).trim() || cardLine(p);
        const Name = i === 0 ? "h1" : "h2";
        const name = cardName(p);
        const photo = hall?.image_url || p.image_url || "";
        // A photo the merchant chose for the hall fills it; so do ours.
        const ownWall = photo !== "" && !hall?.image_url && !isLookPhoto(photo);
        return (
          // Narrower than the phone, so the next arch already shows.
          <article key={p.id} className={cn("hall relative h-full shrink-0 snap-center overflow-hidden lg:w-auto lg:min-w-0 lg:flex-[1_1_0]", products.length > 1 ? "w-[86vw]" : "w-full")}>
            {ownWall ? (
              <div aria-hidden="true" className="absolute inset-0" style={{ background: wall(WALLS[i % WALLS.length]) }} />
            ) : (
              <>
                <div className="hall-photo absolute inset-y-0 inset-x-0">
                  <FillPhoto src={photo} alt={p.name} priority={i === 0} sizes="(min-width:1024px) 45vw, 130vw" className="object-[50%_70%]" />
                </div>
                {!isLookPhoto(photo) && <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-black/70 to-transparent" />}
              </>
            )}
            <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1/4 bg-gradient-to-t from-black/60 to-transparent" />
            {ownWall && (
              <div className="absolute inset-x-[14%] bottom-[7.25rem] top-[41%] mx-auto max-w-[24rem]">
                <div aria-hidden="true" className="absolute -inset-x-3 -top-3 bottom-0 rounded-t-full border border-b-0 border-[#fbeee2]/30" />
                <div aria-hidden="true" className="absolute -bottom-3 inset-x-[6%] h-6 rounded-[50%] bg-black/60 blur-lg" />
                <div className="absolute inset-0 overflow-hidden rounded-t-full">
                  <FillPhoto src={photo} alt={p.name} priority={i === 0} sizes="(min-width:1024px) 24rem, 65vw" />
                  {/* The lamp's warmth over it, and the depth of the niche. */}
                  <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-b from-[#f0cf9f] to-[#d9a878] opacity-45 mix-blend-multiply" />
                  <div aria-hidden="true" className="absolute inset-0 rounded-t-full shadow-[inset_0_0.9rem_3.2rem_rgb(30_8_4/.55)]" />
                </div>
              </div>
            )}
            <StoreLink href={productHref(p)} className="absolute inset-0 flex flex-col items-center px-6 pt-[max(5.5rem,13svh)] text-center">
              <Name className={cn("line-clamp-2 text-balance font-bk-display font-semibold leading-[1.3]", name.length > 14 ? "text-[2.1rem] lg:text-[2.3rem]" : "text-[3.3rem] lg:text-[3.6rem]")}>{name}</Name>
              {notes && <p className="line-clamp-2 max-w-[17rem] text-pretty leading-relaxed opacity-90 lg:text-[1.05rem]">{notes}</p>}
            </StoreLink>
            <div className="absolute inset-x-6 bottom-6 flex items-center justify-between gap-4 border-t border-current/25 pt-4 [--bk-on-primary:#2a0a0f] [--bk-primary:#fbeee2] lg:inset-x-8 lg:bottom-9">
              <LookPrice product={p} locale={locale} className="text-xl" />
              <CardBuy product={p} locale={locale} onPhoto />
            </div>
          </article>
        );
      })}
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "gallery_halls",
  category: "hero",
  name: { en: "Gallery halls", ar: "قاعات العرض" },
  description: {
    en: "Each product stands in a hall of its own. A swipe walks to the next one, and on a computer they stand side by side. An ordinary photo gets an arch and a coloured wall; a tall photo you add to the hall fills it.",
    ar: "كل منتج بقاعة وحده. الزبون يسحب ويمشي للقاعة الثانية، وعلى الكمبيوتر كلها يم بعض. الصورة العادية يصيرلها قوس وحايط ملوّن، والصورة الطويلة اللي تضيفها للقاعة تملأها كلها.",
  },
  thumbnail: "/sections/gallery_halls.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: GalleryHallsRender,
};

registerSection(definition);
export default definition;
