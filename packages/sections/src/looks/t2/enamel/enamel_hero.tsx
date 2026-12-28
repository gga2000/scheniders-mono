// =====================================================================
// Section — enamel_hero
// =====================================================================
// The kitchen under the shop's awning. Its fridge opens under a finger, and
// the opening line hangs over it on an enamel sign, which turns round to a
// second line when the fridge is open. The shop's categories stand below on
// small plates. A shop can put a photo of its own there, or its own products;
// the sign then hangs over their lower edge.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import { shownSize } from "../../../helpers/fit-scale";
import { nameWidth } from "../../../helpers/name-width";
import { pickedProducts, picksFrom } from "../../../helpers/picked-products";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { WholePhoto } from "../../../helpers/whole-photo";
import { Art, photosOf } from "../../t5/scene";
import { doorPicks, doorSchema, resolveDoors, type Door } from "../doors";
import { ENAMEL_ID } from "../ids";
import { fillsBox, flow, longLine, showable, t2String } from "../kit";
import { isCutOut, Pic } from "../pic";
import { Paint } from "../paint";
import { ENAMEL_PARTS, KITCHEN, WIDE_KITCHEN } from "./css";
import { DOOR_PRINTS, DoorPrints } from "./door_prints";
import { Kitchen } from "./kitchen.lazy";
import { TOWERS_FROM_CM } from "./room";

const kitchen = photosOf(ENAMEL_ID);

const schema = z.object({
  headline_i18n: i18nStringOptional,
  /** On the back of the sign: it shows when the fridge is open. */
  open_headline_i18n: i18nStringOptional,
  sub_i18n: i18nStringOptional,
  /** The look's own kitchen with its fridge. On unless turned off; the shop's own photo takes its place. */
  show_scene: z.boolean().optional().catch(undefined),
  image_url: z.string().describe("image"),
  /** Photos of the shop's own products on the fridge's door. On unless turned off. */
  door_photos: z.boolean().optional().catch(undefined),
  /** Which ones; empty = the first in stock, the very tall ones last. */
  product_ids: z.array(z.string()).max(DOOR_PRINTS).optional().catch(undefined),
  cta_label_i18n: i18nStringOptional,
  cta_href: z.string(),
  /** The small plates, words alone; empty = the shop's own categories. */
  items: z.array(doorSchema.omit({ image_url: true })).max(8),
});
export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  headline_i18n: { ar: "كل شي لبيتك", en: "Everything for home", ku: "هەموو شتێک بۆ ماڵەکەت" },
  open_headline_i18n: { ar: "تفضّل، البيت بيتك", en: "Make yourself at home", ku: "فەرموو، ماڵی خۆتە" },
  sub_i18n: undefined,
  show_scene: true,
  image_url: "",
  door_photos: true,
  product_ids: [],
  cta_label_i18n: { ar: "شوف الأجهزة", en: "See the appliances", ku: "ئامێرەکان ببینە" },
  cta_href: "/products",
  items: [],
};

const CTA = "inline-flex min-h-14 items-center whitespace-nowrap rounded-full bg-bk-primary px-9 font-bk-body text-[18px] font-bold text-bk-on-primary transition-transform duration-bk-fast active:scale-[0.98] motion-reduce:transition-none lg:min-h-16 lg:px-12 lg:text-[20px]";

/** One pane of the window. Our cut-out examples stand in it; a shop's own
 *  photo, with its own ground, is an enamel panel that fills it. */
function Pane({ src, nth }: { src: string; nth: number }) {
  const first = nth === 0;
  const sizes = first ? "(max-width:768px) 100vw, (max-width:1024px) 50vw, 34vw" : "(max-width:1024px) 50vw, 34vw";
  const cut = isCutOut(src);
  return (
    <div className={cn("flex-1", cut ? "relative overflow-hidden bg-bk-surface-alt shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--bk-ink)_16%,transparent)]" : "en-panel !rounded-[20px]", nth === 1 && "hidden md:block", nth > 1 && "hidden lg:block")}>
      {cut ? <Pic src={src} alt="" priority={first} sizes={sizes} className="p-6" /> : <WholePhoto src={src} alt="" priority={first} sizes={sizes} crop={0.2} />}
    </div>
  );
}

function Plates({ doors }: { doors: readonly Door[] }) {
  if (doors.length < 2) return null;
  return (
    <ul className="mx-auto flex w-fit max-w-full snap-x gap-2.5 overflow-x-auto scroll-px-4 px-4 pb-2 [scrollbar-width:none] lg:flex-wrap lg:justify-center lg:overflow-visible">
      {doors.map((d) => (
        <li key={d.key} className="shrink-0 snap-start">
          <StoreLink href={d.href} data-i18n-field={d.field} className="en-label inline-flex min-h-[52px] items-center px-[clamp(22px,6.6vw,28px)] font-bk-display text-[20px] font-semibold text-bk-primary-text transition-transform hover:-translate-y-0.5 motion-reduce:transition-none lg:px-9 lg:text-[24px]">
            {d.label}
          </StoreLink>
        </li>
      ))}
    </ul>
  );
}

/** A print is square: what towers over a shelf would be a thin stripe in it, and
 *  a fridge on the fridge's door at that. Those come after the others. */
const towers = (p: Product) => (shownSize(p, undefined)?.size.height_cm ?? 0) >= TOWERS_FROM_CM;
const lowFirst = (products: readonly Product[]) => [...products].sort((a, b) => Number(towers(a)) - Number(towers(b)));

function EnamelHero({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { locale } = ctx.runtime;
  const own = props.image_url.trim();
  const headline = resolveI18n(props.headline_i18n, locale).trim();
  const sub = resolveI18n(props.sub_i18n, locale).trim();
  const cta = resolveI18n(props.cta_label_i18n, locale).trim();
  const doors = resolveDoors(props.items, ctx, 8);
  const go = (className: string) =>
    cta && (
      <StoreLink href={props.cta_href || "/products"} data-i18n-field="cta_label_i18n" className={cn(CTA, className)}>
        {cta}
      </StoreLink>
    );

  if (!own && props.show_scene !== false) {
    const back = resolveI18n(props.open_headline_i18n, locale).trim();
    const more = sub && (
      <p data-i18n-field="sub_i18n" className="en-more font-bk-body text-bk-ink">
        {sub}
      </p>
    );
    const line = "en-line text-balance font-bk-display font-bold text-bk-primary-text";
    const picked = pickedProducts(props.product_ids ?? [], ctx);
    const prints = props.door_photos === false ? [] : (picked.length > 0 ? picked : lowFirst(showable(ctx.products))).filter((p) => p.image_url);
    return (
      <section className={cn("en-open relative bg-bk-surface-alt pb-10 lg:pb-14", flow(locale))}>
        <Paint look="enamel" css={ENAMEL_PARTS} />
        <Paint look="enamel-kitchen" css={KITCHEN} />
        <div className="en-window">
          <Kitchen
            photo={<Art tall={kitchen("hero")} wide={kitchen("hero-wide")} when={WIDE_KITCHEN} vw={[150, 116]} eager />}
            steps={kitchen("door")}
            inside={kitchen("open")}
            words={{ open: t2String("fridge_open", locale), shut: t2String("fridge_shut", locale) }}
            prints={prints.length > 0 && <DoorPrints products={prints} locale={locale} />}
          >
            {headline && (
              <div className="en-hang">
                <div className="en-sign">
                  <div className="en-turn">
                    <div className="en-plate en-face">
                      <h1 data-i18n-field="headline_i18n" className={line} style={fillsBox(headline, locale)}>
                        {headline}
                      </h1>
                      {more}
                    </div>
                    {back && (
                      <div className="en-plate en-face">
                        <p data-i18n-field="open_headline_i18n" className={line} style={fillsBox(back, locale)}>
                          {back}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </Kitchen>
        </div>
        {go("en-go absolute z-[1]")}
        <div className="en-under">
          {more}
          <Plates doors={doors} />
        </div>
      </section>
    );
  }

  // With no photo of a room, the products themselves stand in the window.
  const panes = own ? [] : showable(ctx.products).filter((p) => p.image_url).slice(0, 3);
  if (!own && panes.length === 0 && !headline) return null;
  return (
    // Clipped sideways: the plate swings in, and its corner would widen the page on a phone.
    <section className={cn("relative overflow-x-clip bg-bk-surface-alt pb-12 lg:pb-16", flow(locale))}>
      <Paint look="enamel" css={ENAMEL_PARTS} />
      <div className={cn("relative overflow-hidden", own ? "h-[min(62svh,100svh_-_17rem_-_var(--t2-over,0px))] max-h-[640px] min-h-[300px] lg:h-[min(66svh,100svh_-_19.25rem_-_var(--t2-over,0px))] lg:max-h-[760px] lg:min-h-[250px]" : "h-[min(56svh,100svh_-_17rem_-_var(--t2-over,0px))] max-h-[640px] min-h-[290px] lg:h-[min(56svh,100svh_-_19.25rem_-_var(--t2-over,0px))] lg:min-h-[250px]")}>
        {own ? (
          <Pic src={own} alt="" mode="fill" priority sizes="100vw" className="object-[50%_60%]" />
        ) : (
          <div className="flex h-full gap-2.5 bg-bk-surface p-2.5 pt-7 lg:gap-4 lg:p-4 lg:pt-9">
            {panes.map((p, i) => (
              <Pane key={p.id} src={p.image_url ?? ""} nth={i} />
            ))}
          </div>
        )}
      </div>
      <div className="relative -mt-24 px-5 text-center lg:-mt-28">
        {headline && (
          <h1
            data-i18n-field="headline_i18n"
            className="en-plate en-swing mx-auto w-fit max-w-full text-balance !rounded-[120px] px-9 py-7 font-bk-display max-lg:[@media(max-height:600px)]:py-4 text-[length:max(30px,var(--k)*clamp(44px,13.5vw,120px))] font-bold leading-[1.4] text-bk-primary-text lg:text-[length:max(44px,var(--k-lg)*clamp(72px,min(17svh,(100vw_-_16.5rem)/var(--ems)),120px))] lg:!rounded-[200px] lg:px-28 lg:py-8"
            // On a computer the plate holds the line whole, as long as it stays large.
            style={{ ...longLine(headline, 22, 5.4, 5.4), ["--ems" as string]: `calc(${nameWidth(headline)}*var(--bk-display-wide,.9))` }}
          >
            {headline}
          </h1>
        )}
        {sub && (
          <p data-i18n-field="sub_i18n" className="mx-auto mt-6 max-w-md text-pretty font-bk-body text-[17px] leading-relaxed text-bk-ink">
            {sub}
          </p>
        )}
        {go("mt-6 lg:mt-5")}
      </div>
      <div className="mt-9">
        <Plates doors={doors} />
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "enamel_hero",
  category: "hero",
  name: { en: "Kitchen with a fridge that opens", ar: "مطبخ وثلاجته تنفتح" },
  description: {
    en: "A kitchen whose fridge opens under a finger, your line on a sign over it, and your categories on small plates. Your own photo can take its place.",
    ar: "مطبخ ثلاجته تنفتح بالإصبع، وجملتك على لوحة فوگها، وتصنيفاتك على لوحات صغيرة. وتكدر تحط صورتك بداله.",
  },
  showsWhen: { en: "Needs a photo of the place, a headline, or a product with a photo.", ar: "يحتاج صورة للمكان، أو جملة، أو منتج عليه صورة." },
  thumbnail: "/sections/enamel_hero.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  picks: (raw) => [...doorPicks(raw), ...picksFrom("product_ids")(raw)],
  render: EnamelHero,
};

registerSection(definition);
export default definition;
