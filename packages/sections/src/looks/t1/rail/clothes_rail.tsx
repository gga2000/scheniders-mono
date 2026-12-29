// =====================================================================
// Section — clothes_rail
// =====================================================================
// The opening of the rail look: a quiet room with one metal rail across it
// and the shop's pieces hanging from it, turned sideways like clothes in a
// wardrobe. The one in the middle faces the shopper, with its name, price
// and button under it. Swipe (or hover, or the arrows) and the next one
// comes round. The pieces are the shop's own products, newest first unless
// the merchant names them; bare hangers fill a rail that has few.
// =====================================================================

import { z } from "zod";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { editorialUnitsLeft } from "../../../helpers/editorial-card";
import { formatPrice } from "../../../helpers/format";
import { pickedProducts, picksFrom } from "../../../helpers/picked-products";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import type { Product } from "../../../types";
import { ClothesRailClient } from "./clothes_rail.lazy";
import { BareHanger, HungPhoto, RailStyle } from "./parts";
import { railPhoto } from "./photo";
import { railString } from "./strings";
import { OPENING_CSS } from "./styles";

const schema = z.object({
  headline_i18n: i18nStringOptional,
  cta_label_i18n: i18nStringOptional,
  /** The pieces on the rail, in order; empty = the newest in stock. */
  product_ids: z.array(z.string()).max(8).optional(),
  /** How many pieces hang when the shop picked none itself. */
  limit: z.number().int().min(2).max(8),
  note_i18n: i18nStringOptional,
});

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  headline_i18n: { ar: "شوفي كل قطعة على راحتچ", en: "Take your time with each piece", ku: "بە ئارامی سەیری هەر پارچەیەک بکە" },
  cta_label_i18n: { ar: "شوفي القطعة", en: "See this piece", ku: "پارچەکە ببینە" },
  product_ids: [],
  limit: 8,
  note_i18n: {
    ar: "الدفع عند الاستلام، وتوصيل لكل المحافظات",
    en: "Cash on delivery, to every governorate",
    ku: "پارەدان لە کاتی وەرگرتن، گەیاندن بۆ هەموو پارێزگاکان",
  },
};

/** Garments and hangers together fill this many places on a wide rail. */
const PLACES = 8;
const RATIO = 0.5;
const CLIP_RATIO = 0.66;

function railPieces(props: Props, ctx: SectionRenderContext): Product[] {
  const picked = pickedProducts(props.product_ids ?? [], ctx).filter((p) => p.image_url);
  if (picked.length > 0) return picked;
  const withPhoto = ctx.products.filter((p) => p.image_url);
  const inStock = withPhoto.filter((p) => editorialUnitsLeft(p) > 0);
  return (inStock.length > 0 ? inStock : withPhoto).slice(0, props.limit);
}

/** Two hangers each side on a phone, where they are also the room the first
 *  and last piece need to reach the middle; on a computer, the free places. */
function hangers(wide: number, side: "before" | "after", rtl: boolean) {
  return Array.from({ length: Math.max(2, wide) }, (_, i) => {
    const only = i >= wide ? "phone" : i >= 2 ? "wide" : undefined;
    const o = side === "before" ? -PLACES - 1 + i : PLACES + 1 + i;
    return (
      <li
        key={`${side}${i}`}
        aria-hidden="true"
        className="ra-i ra-bare"
        data-only={only}
        data-side={side}
        style={{ "--o": rtl ? -o : o } as React.CSSProperties}
      >
        <div className="ra-turn">
          <span className="ra-hang">
            <BareHanger />
          </span>
        </div>
      </li>
    );
  });
}

function Piece({ product, cta, locale, first, eager }: { product: Product; cta: string; locale: LocaleCode; first: boolean; eager: boolean }) {
  const href = `/products/${encodeURIComponent(product.slug ?? product.id)}`;
  const name = cardName(product);
  return (
    <>
      <div className="ra-turn">
        <StoreLink
          href={href}
          aria-label={name}
          draggable={false}
          className="block focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-bk-primary"
        >
          <HungPhoto
            src={product.image_url}
            alt={name}
            ratio={RATIO}
            clipRatio={CLIP_RATIO}
            sizes="(max-width: 1023px) 90vw, 36vw"
            priority={first}
            eager={eager}
          >
            <span className="ra-shade" />
          </HungPhoto>
        </StoreLink>
      </div>
      <div className="ra-cap flex flex-col items-center text-center">
        <h2 data-i18n-field className="line-clamp-1 max-w-full font-bk-display text-[23px] leading-[1.6] text-bk-ink lg:text-[26px]">
          {name}
        </h2>
        <p className="font-bk-body text-[15px] tabular-nums text-bk-ink-soft">
          <bdi>{formatPrice(product.price, locale)}</bdi>
        </p>
        <StoreLink
          href={href}
          className="mt-3 inline-flex min-h-12 items-center justify-center bg-bk-primary px-10 font-bk-body text-[15px] font-medium text-bk-on-primary transition-colors duration-bk-fast hover:bg-bk-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bk-primary"
        >
          {cta}
        </StoreLink>
      </div>
    </>
  );
}

function ClothesRail({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const pieces = railPieces(props, ctx);
  if (pieces.length === 0) return null;
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const start = Math.min(2, Math.floor((pieces.length - 1) / 2));
  const free = Math.max(0, PLACES - pieces.length);
  const headline = resolveI18n(props.headline_i18n, locale).trim();
  const note = resolveI18n(props.note_i18n, locale).trim();
  const cta = resolveI18n(props.cta_label_i18n, locale).trim() || resolveI18n(defaultProps.cta_label_i18n, locale);
  // A shop's own photos hang shorter and wider than the look's tall ones.
  const tall = pieces.some((p) => railPhoto(p.image_url));
  const room = {
    "--dir": rtl ? -1 : 1,
    "--ar": tall ? RATIO : CLIP_RATIO,
    "--drop": tall ? "0px" : "30px",
  } as React.CSSProperties;
  return (
    <section className="ra-room pb-5 pt-3 lg:pb-8 lg:pt-8" style={room}>
      <RailStyle />
      <style href="bk-t1-rail-opening" precedence="bk-sections">
        {OPENING_CSS}
      </style>
      <ClothesRailClient
        items={pieces.map((p, i) => ({
          id: p.id,
          node: <Piece product={p} cta={cta} locale={locale} first={i === start} eager={i <= start + 1} />,
        }))}
        start={start}
        rtl={rtl}
        before={hangers(Math.floor(free / 2), "before", rtl)}
        after={hangers(Math.ceil(free / 2), "after", rtl)}
        headline={
          <h1
            data-i18n-field="headline_i18n"
            className={headline ? "font-bk-display text-[clamp(26px,8vw,34px)] leading-[1.6] text-bk-ink lg:text-[clamp(42px,4vw,64px)] lg:leading-[1.5]" : "sr-only"}
          >
            {headline || ctx.tenant.business_name}
          </h1>
        }
        labels={{ prev: railString("prev", locale), next: railString("next", locale) }}
      />
      {note && (
        <p data-i18n-field="note_i18n" className="mt-4 px-5 text-center font-bk-body text-[13px] leading-relaxed text-bk-ink-soft lg:mt-6 lg:text-sm">
          {note}
        </p>
      )}
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "clothes_rail",
  category: "hero",
  name: { en: "Clothes rail", ar: "تعليقة الملابس" },
  description: {
    en: "Your pieces hanging on one long rail: swipe and the one in the middle turns to face the shopper.",
    ar: "قطعك معلّقة على تعليقة وحدة طويلة: تسحب الزبونة والقطعة اللي بالنص تلتفت عليها.",
  },
  thumbnail: "/sections/clothes_rail.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  picks: picksFrom("product_ids"),
  render: ClothesRail,
};

registerSection(definition);
export default definition;
