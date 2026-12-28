// =====================================================================
// Section — charm_rail
// =====================================================================
// «كمّل طلعتك»: the small things of a bag shop hang on gold hooks from a
// leather strap along a sunny wall. The strap runs under the finger and
// everything on it swings. Each has its price and goes straight in the cart.
// =====================================================================

import Image from "next/image";
import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { picksFrom } from "../../../helpers/picked-products";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { CardBuy, LookPrice, ProductPhoto, productHref } from "../../t3/shared";
import { findFor } from "../../t6/find";
import { CharmRailClient } from "./charm_rail.lazy";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  body_i18n: i18nStringOptional,
  product_ids: z.array(z.string()).max(12),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "كمّل طلعتك", en: "Finish the look", ku: "جوانییەکەت تەواو بکە" },
  body_i18n: { ar: "جرّ الحزام", en: "Pull the strap", ku: "قایشەکە ڕابکێشە" },
  product_ids: [],
};

const PHOTOS = "/example-products/looks/t9_janta";
/** What goes with a bag, when the merchant has not said. */
const SMALL_THINGS = ["مناظر", "نظارة", "نظارات", "حزام", "محفظة", "وشاح", "شال", "سكارف", "ميدالية", "ساعة", "سوار", "sunglasses", "belt", "wallet", "scarf", "keychain", "watch"];
const BAND = `url(${PHOTOS}/strap.webp) 0 50%/auto 100% repeat-x`;

function CharmRailRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const { products } = findFor(ctx, { ids: props.product_ids, words: SMALL_THINGS, limit: 12, least: 3 });
  const hint = resolveI18n(props.body_i18n, locale);
  if (products.length === 0) return null;
  return (
    <section className="relative overflow-hidden text-bk-ink" style={{ background: `linear-gradient(rgb(255 236 176/.5),transparent 30%,rgb(214 150 40/.28)),url(${PHOTOS}/plaster.webp) 50% 0/380px #f8d794` }}>
      <div className="px-5 pt-14 text-center lg:pt-24">
        <h2 data-i18n-field="heading_i18n" className="text-balance font-bk-display text-[3.3rem] font-extrabold leading-[1.3] lg:text-[7rem]">{resolveI18n(props.heading_i18n, locale)}</h2>
        {hint && <p data-i18n-field="body_i18n" className="mt-1 text-lg font-bold lg:mt-2 lg:text-2xl">{hint}</p>}
      </div>
      <div className="relative mt-8 pb-14 lg:mt-14 lg:pb-20">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-[2] h-12 shadow-[0_10px_16px_rgb(110_64_0/.35)] lg:h-[4.5rem]" style={{ background: BAND }} />
        <CharmRailClient
          locale={locale}
          className="flex snap-x gap-5 overflow-x-auto overflow-y-hidden px-5 pb-6 pt-7 [scrollbar-width:none] lg:cursor-grab lg:gap-12 lg:px-16 lg:pt-10 lg:active:cursor-grabbing [&>:first-child]:ms-auto [&>:last-child]:me-auto"
        >
          {products.map((p) => (
            <li key={p.id} className="w-[39vw] max-w-[14rem] shrink-0 snap-center lg:w-[17rem] lg:max-w-none">
              <div data-charm className="relative origin-[50%_0] pt-[4.6rem] will-change-transform lg:pt-[6.4rem]">
                <Image src={`${PHOTOS}/hook.webp`} alt="" width={193} height={520} sizes="56px" draggable={false} className="pointer-events-none absolute left-1/2 top-0 z-[1] h-auto w-9 -translate-x-1/2 drop-shadow-[6px_8px_5px_rgb(110_64_0/.35)] lg:w-[3.25rem]" />
                <div className="relative">
                  <StoreLink href={productHref(p)} aria-label={p.name} draggable={false} className="relative block aspect-[4/5] overflow-hidden rounded-[1.4rem] bg-bk-surface-alt shadow-[12px_18px_24px_rgb(110_64_0/.38)] lg:rounded-[1.9rem]">
                    <ProductPhoto product={p} sizes="(min-width:1024px) 17rem, 39vw" className="[-webkit-user-drag:none]" />
                    <span aria-hidden="true" className="absolute left-1/2 top-3 size-5 -translate-x-1/2 rounded-full bg-[#3a2205] shadow-[0_0_0_3.5px_#e3b545,0_1px_0_4px_rgb(90_52_0/.5),inset_0_3px_4px_rgb(0_0_0/.6)] lg:top-4 lg:size-7" />
                  </StoreLink>
                  <div className={cn("absolute bottom-3 z-[2]", rtl ? "left-3" : "right-3")}>
                    <CardBuy product={p} locale={locale} onPhoto />
                  </div>
                </div>
              </div>
              <StoreLink href={productHref(p)} draggable={false} className={cn("flex flex-col items-center px-1 pt-5 text-center lg:pt-7", rtl && "[direction:rtl]")}>
                <span dir="auto" className="line-clamp-2 text-balance text-[1.1rem] font-semibold leading-snug lg:text-2xl">{cardName(p)}</span>
                <LookPrice product={p} locale={locale} className="mt-0.5 justify-center font-bk-display text-[1.45rem] font-extrabold leading-[1.3] lg:text-[2.2rem]" />
              </StoreLink>
            </li>
          ))}
        </CharmRailClient>
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "charm_rail",
  category: "products",
  name: { en: "Things on a strap", ar: "أغراض معلّگة بحزام" },
  description: {
    en: "Your small things hang on gold hooks from a leather strap. The shopper pulls the strap and they swing. Every one has its price and an add button.",
    ar: "أغراضك الصغيرة معلّگة بحزام جلد. الزبون يجرّ الحزام وتتأرجح، وكل وحدة بسعرها وزر إضافة.",
  },
  thumbnail: "/sections/charm_rail.svg",
  valid_on: ["home", "category", "product", "about"],
  needsFullCatalogue: true,
  schema,
  defaultProps,
  picks: picksFrom("product_ids"),
  render: CharmRailRender,
};

registerSection(definition);
export default definition;
