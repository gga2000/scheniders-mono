// =====================================================================
// Section — camp_hours
// =====================================================================
// A camping shop's opening: one camp in the desert, and the scroll is the
// night. It starts at sunset; as the shopper scrolls the clock in the sky
// runs, the fire is lit, the stars come out and turn, and it ends with the
// morning's tea. Every hour brings the thing the shop sells for it.
//
// Honest by construction: a product stands in an hour because the merchant
// put it there or its own name says so. Otherwise the shop's first ones are
// simply shown along the way, and nothing says they are for that hour.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import { pickedProducts, picksFrom } from "../../../helpers/picked-products";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { CardBuy, LookPrice, ProductPhoto, chooseProducts, productHref } from "../../t3/shared";
import { findFor } from "../find";
import { CampHoursClient } from "./camp_hours.lazy";
import { HOURS, type Hour } from "./hours";

const schema = z.object({
  /** In the sky at sunset, before the clock starts to run. */
  heading_i18n: i18nStringSchema,
  body_i18n: i18nStringOptional,
  night_word_i18n: i18nStringSchema,
  stars_word_i18n: i18nStringSchema,
  morning_word_i18n: i18nStringSchema,
  /** One for each hour, in their order: sunset, fire, stars, morning. */
  product_ids: z.array(z.string()).max(4),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "يلا نكشت", en: "Let's go camping", ku: "با بچینە دەشت" },
  body_i18n: { ar: "نزّل وخلي الليل يمر", en: "Scroll, and let the night go by", ku: "بچۆ خوارەوە و با شەو تێپەڕێت" },
  night_word_i18n: { ar: "العشا عالنار", en: "Dinner is on the fire", ku: "نانی شەو لەسەر ئاگرە" },
  stars_word_i18n: { ar: "نام جوه النجوم", en: "Sleep under the stars", ku: "لەژێر ئەستێرەکان بخەوە" },
  morning_word_i18n: { ar: "چاي الصبح", en: "Morning tea", ku: "چای بەیانی" },
  product_ids: [],
};

/** What each hour of a trip needs, by the names shops write. */
const NEEDS: Record<Hour, readonly string[]> = {
  sunset: ["خيمة", "خيم", "كرسي", "كراسي", "مظلة", "بساط", "ميز", "tent", "chair", "canopy", "table"],
  night: ["منقلة", "منقل", "شواية", "شوي", "فحم", "طباخ", "سيخ", "فانوس", "grill", "bbq", "stove", "charcoal", "lantern"],
  stars: ["كيس نوم", "فرشة", "بطانية", "مخدة", "فانوس", "لايت", "كشاف", "sleeping bag", "mattress", "blanket", "pillow", "lantern", "torch"],
  morning: ["ترمس", "ثرمز", "كتلي", "قوري", "ابريق", "استكان", "چاي", "شاي", "گهوة", "flask", "thermos", "kettle", "teapot", "tea", "coffee"],
};

/** One product an hour, none of them twice: the merchant's, the one whose
 *  name says so, else the next one in the shop. */
function forHours(props: Props, ctx: SectionRenderContext): (Product | null)[] {
  const picks = props.product_ids.map((id) => pickedProducts([id], ctx)[0]);
  const taken = new Set(picks.flatMap((p) => (p ? [p.id] : [])));
  const free = () => ctx.products.filter((p) => !taken.has(p.id));
  const known = HOURS.map((hour, i) => {
    const pick = picks[i];
    if (pick) return pick;
    const found = findFor({ products: free() }, { ids: [], words: NEEDS[hour], limit: 1, least: 1 });
    const first = found.sure ? found.products[0] : undefined;
    if (first) taken.add(first.id);
    return first ?? null;
  });
  const rest = chooseProducts([], { products: free() }, ctx.products.length);
  return known.map((p) => p ?? rest.shift() ?? null);
}

/** On a phone a line at the foot of the scene, on a computer a print
 *  standing on the sand. */
function HourProduct({ product, locale }: { product: Product; locale: SectionRenderContext["runtime"]["locale"] }) {
  const rtl = readsRtl(locale);
  return (
    <div className={cn("flex max-w-[30rem] items-center gap-4 lg:relative lg:block", rtl && "ml-auto flex-row-reverse")}>
      <StoreLink href={productHref(product)} aria-label={product.name} className="relative block aspect-square w-[min(6.25rem,26cqw)] shrink-0 overflow-hidden rounded-[1.4rem] bg-[#c07a55] shadow-[0_10px_26px_-6px_rgb(10_4_20/.55)] lg:w-full lg:rounded-[1.75rem]">
        <ProductPhoto product={product} sizes="(min-width:1024px) 18rem, 7rem" />
      </StoreLink>
      <StoreLink href={productHref(product)} className={cn("camp-small block min-w-0 flex-1 lg:mt-2.5", rtl ? "text-right [direction:rtl]" : "text-left")}>
        <span className="line-clamp-2 text-[1.05rem] font-semibold leading-snug lg:line-clamp-1 lg:text-lg">{cardName(product)}</span>
        <LookPrice product={product} locale={locale} className="font-bk-display text-[min(1.95rem,8.4cqw)] font-black leading-tight lg:text-[2.1rem]" />
      </StoreLink>
      {/* With a piece in the bag the button is a counter. On a phone it
          stands up beside the photo: lying down it would cover the price. */}
      <div
        className={cn(
          "flex h-11 shrink-0 items-center [--bk-on-primary:#2a1533] [--bk-primary:#ff9a3d] max-lg:[&_[data-catalog-stepper]]:flex-col-reverse max-lg:[&_[data-catalog-stepper]]:gap-0 lg:absolute lg:top-3",
          rtl ? "lg:left-3" : "lg:right-3",
        )}
      >
        <CardBuy product={product} locale={locale} onPhoto />
      </div>
    </div>
  );
}

function CampHoursRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  return (
    <CampHoursClient
      words={[props.heading_i18n, props.night_word_i18n, props.stars_word_i18n, props.morning_word_i18n].map((w) => resolveI18n(w, locale))}
      hint={resolveI18n(props.body_i18n, locale)}
      products={forHours(props, ctx).map((p) => (p ? <HourProduct key={p.id} product={p} locale={locale} /> : null))}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "camp_hours",
  category: "hero",
  name: { en: "A night in the desert", ar: "ليلة بالبر" },
  description: {
    en: "One camp from sunset to morning. The scroll turns the clock: the fire is lit, the stars come out, the tea is ready, and each hour brings its product.",
    ar: "مخيم واحد من المغرب للصبح. كل ما ينزّل الزبون تمشي الساعة: تشتعل النار، تطلع النجوم، يجهز الچاي، وكل ساعة وياها منتجها.",
  },
  thumbnail: "/sections/camp_hours.svg",
  valid_on: ["home"],
  needsFullCatalogue: true,
  schema,
  defaultProps,
  picks: picksFrom("product_ids"),
  render: CampHoursRender,
};

registerSection(definition);
export default definition;
