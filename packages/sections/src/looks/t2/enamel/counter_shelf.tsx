// =====================================================================
// Section — counter_shelf
// =====================================================================
// A kitchen seen from the front, drawn to scale: the tall appliances stand
// on the floor and the small ones on cupboards 90 cm high, every one at its
// real height beside the others, from the size the merchant entered. A
// product with no size stands on a cupboard as a tile and shows no measure.
// =====================================================================

import { z } from "zod";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import { shownSize } from "../../../helpers/fit-scale";
import { formatPriceParts } from "../../../helpers/format";
import { pickedProducts, picksFrom } from "../../../helpers/picked-products";
import { cardName } from "../../../helpers/product-name";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { WholePhoto } from "../../../helpers/whole-photo";
import { flow, productHref, showable } from "../kit";
import { isCutOut } from "../pic";
import { Paint } from "../paint";
import { ENAMEL_PARTS } from "./css";
import { cm, Piece, TALL_FROM_CM } from "./piece";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  subheading_i18n: i18nStringOptional,
  /** Chosen products; empty = the shop's newest. */
  product_ids: z.array(z.string()).max(12),
});
export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "بحجمهم الحقيقي", en: "At their real size", ku: "بە قەبارەی ڕاستەقینە" },
  subheading_i18n: { ar: "وحدة يم الثانية، حتى تعرف شكد ياخذ مكان", en: "Side by side, so you see how much room each one takes", ku: "تەنیشت یەک، تا بزانیت چەند شوێن دەگرێت" },
  product_ids: [],
};

const CUPBOARD_CM = 88;
/** The height given to a product whose size nobody entered. */
const PLAIN_CM = 32;

/** The size a product is drawn at: its own, or its first size option's. */
const sizeOf = (p: Product) => shownSize(p, undefined)?.size ?? null;

type Unit = { tall: Product } | { small: Product[] };

/** Tall, cupboard, tall, cupboard… so no two big ones block the view. */
export function layoutKitchen(products: Product[]): Unit[] {
  const isTall = (p: Product) => (sizeOf(p)?.height_cm ?? 0) >= TALL_FROM_CM;
  const tall = products.filter(isTall);
  const small = products.filter((p) => !isTall(p));
  const per = Math.max(1, Math.min(3, Math.ceil(small.length / Math.max(1, tall.length))));
  const units: Unit[] = [];
  while (tall.length > 0 || small.length > 0) {
    const t = tall.shift();
    if (t) units.push({ tall: t });
    const s = small.splice(0, per);
    if (s.length > 0) units.push({ small: s });
  }
  return units;
}

function Tag({ product, locale, className }: { product: Product; locale: LocaleCode; className?: string }) {
  const price = formatPriceParts(product.price, locale);
  return (
    <span className={cn("block text-center", className)}>
      <span className="line-clamp-2 font-bk-body text-[13px] font-semibold leading-[1.5] text-bk-ink lg:text-[16px]">{cardName(product)}</span>
      <span className="block whitespace-nowrap font-bk-display text-[17px] font-bold leading-[1.6] tabular-nums text-bk-primary-text lg:text-[23px]">
        <bdi>{price.amount}</bdi> <span className="font-bk-body text-[10.5px] font-medium">{price.currency}</span>
      </span>
    </span>
  );
}

function Height({ cm: height, locale }: { cm: number | undefined; locale: LocaleCode }) {
  if (!height) return null;
  return (
    <span className="mb-2 block text-center font-bk-body text-[12px] font-medium tabular-nums text-bk-ink-soft">
      <bdi>{height}</bdi> {locale === "en" ? "cm" : "سم"}
    </span>
  );
}

const LIFT = "mx-auto transition-transform duration-300 group-hover:-translate-y-1 motion-reduce:transition-none";

/** On the floor, its price under it once the floor is drawn. */
function Tall({ product, locale, column }: { product: Product; locale: LocaleCode; column: number }) {
  const size = sizeOf(product);
  if (!size) return null;
  return (
    <>
      <StoreLink href={productHref(product)} className="group row-start-1 block" style={{ gridColumn: column }}>
        <Height cm={size.height_cm} locale={locale} />
        <Piece src={product.image_url!} width={size.width_cm} height={size.height_cm} sizes="320px" className={LIFT} />
      </StoreLink>
      <StoreLink href={productHref(product)} tabIndex={-1} aria-hidden="true" className="row-start-3 grid place-items-start justify-center self-start pt-4" style={{ gridColumn: column }}>
        {/* As wide as a cupboard whatever the piece is, without pushing the next one away. */}
        <Tag product={product} locale={locale} className="-mx-8 w-[132px] lg:w-[200px]" />
      </StoreLink>
    </>
  );
}

function OnCupboard({ product, locale }: { product: Product; locale: LocaleCode }) {
  const size = sizeOf(product);
  return (
    <StoreLink href={productHref(product)} className="group flex min-w-[132px] flex-col justify-end lg:min-w-[200px]">
      <Height cm={size?.height_cm} locale={locale} />
      {size || isCutOut(product.image_url) ? (
        <Piece src={product.image_url!} width={size?.width_cm ?? PLAIN_CM} height={size?.height_cm ?? PLAIN_CM} sizes="220px" className={LIFT} />
      ) : (
        // A shop's own photo of a product without a size: a tile as wide as the cupboard.
        <span className={cn("en-panel block aspect-square w-[132px] lg:w-[200px]", LIFT)}>
          <WholePhoto src={product.image_url!} alt="" sizes="220px" />
        </span>
      )}
      <span className="block h-2.5 bg-bk-primary lg:h-3.5" aria-hidden="true" />
      <span className="en-door flex flex-col justify-center px-3" style={{ height: cm(CUPBOARD_CM) }}>
        <span aria-hidden="true" className="mx-auto mb-3 h-3 w-3 rounded-full bg-bk-primary shadow-[0_2px_3px_rgb(0_0_0/0.3)]" />
        <Tag product={product} locale={locale} className="mx-auto max-w-[180px]" />
      </span>
    </StoreLink>
  );
}

function CounterShelf({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { locale } = ctx.runtime;
  const chosen = showable(pickedProducts(props.product_ids, ctx));
  const products = (chosen.length > 0 ? chosen : showable(ctx.products)).slice(0, 12);
  if (products.length < 3) return null;
  const heading = resolveI18n(props.heading_i18n, locale).trim();
  const sub = resolveI18n(props.subheading_i18n, locale).trim();
  // «At their real size» is only said when the sizes are there to show it.
  const sized = products.filter(sizeOf).length >= Math.ceil(products.length / 2);
  const units = layoutKitchen(products);
  return (
    <section className={cn("en-kitchen bg-bk-surface", sized ? "pt-14 lg:pt-24" : "pt-4 lg:pt-6", flow(locale))}>
      <Paint look="enamel" css={ENAMEL_PARTS} />
      {sized && (
        <div className="px-5 text-center">
          {heading && (
            <h2 data-i18n-field="heading_i18n" className="text-balance font-bk-display text-[40px] font-bold leading-[1.4] text-bk-primary-text lg:text-[68px]">
              {heading}
            </h2>
          )}
          {sub && (
            <p data-i18n-field="subheading_i18n" className="mx-auto max-w-sm text-balance font-bk-body text-[16px] leading-relaxed text-bk-ink-soft lg:max-w-none lg:text-lg">
              {sub}
            </p>
          )}
        </div>
      )}
      <div className="mt-8 overflow-x-auto overscroll-x-contain bg-bk-surface [scrollbar-width:none] lg:mt-12">
        {/* A column to a unit, between two that take what is left: the pieces, the floor under all of them, the prices. */}
        <div className="grid w-max min-w-full items-end gap-x-6 lg:gap-x-10" style={{ gridTemplateColumns: `minmax(0,1fr) repeat(${units.length},auto) minmax(0,1fr)` }}>
          {units.map((u, i) =>
            "tall" in u ? (
              <Tall key={u.tall.id} product={u.tall} locale={locale} column={i + 2} />
            ) : (
              <div key={u.small[0].id} className="row-start-1 flex items-end" style={{ gridColumn: i + 2 }}>
                {u.small.map((p) => (
                  <OnCupboard key={p.id} product={p} locale={locale} />
                ))}
              </div>
            ),
          )}
          <div className="en-floor row-start-2 h-[66px] border-t-[3px] border-bk-primary lg:h-[88px]" style={{ gridColumn: "1 / -1" }} aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "counter_shelf",
  category: "products",
  name: { en: "Kitchen drawn to scale", ar: "المطبخ بالحجم الحقيقي" },
  description: {
    en: "Your appliances side by side at their real height, from the size on each product.",
    ar: "أجهزتك وحدة يم الثانية بطولها الحقيقي، من قياسات كل منتج.",
  },
  showsWhen: { en: "Needs 3 products with a photo.", ar: "يحتاج 3 منتجات عليها صور.", at: "products" },
  thumbnail: "/sections/counter_shelf.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  drawsSize: true,
  picks: picksFrom("product_ids"),
  render: CounterShelf,
};

registerSection(definition);
export default definition;
