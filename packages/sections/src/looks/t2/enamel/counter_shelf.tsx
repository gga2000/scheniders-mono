// =====================================================================
// Section — counter_shelf
// =====================================================================
// A kitchen seen from the front, drawn to scale: the tall appliances stand
// on the floor and the small ones on cupboards 90 cm high, every one at its
// real height beside the others, from the size the merchant entered. A
// product with no size stands on a cupboard at one common height and shows
// no measure.
// =====================================================================

import { z } from "zod";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import { formatPriceParts } from "../../../helpers/format";
import { cardName } from "../../../helpers/product-name";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { flow, productHref, showable } from "../kit";
import { isCutOut, Pic } from "../pic";
import { Paint } from "../paint";
import { ENAMEL_PARTS } from "./css";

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
const TALL_FROM_CM = 60;
/** The height given to a product whose size nobody entered. */
const PLAIN_CM = 32;
const cm = (n: number) => `calc(var(--cm) * ${n})`;

type Unit = { tall: Product } | { small: Product[] };

/** Tall, cupboard, tall, cupboard… so no two big ones block the view. */
export function layoutKitchen(products: Product[]): Unit[] {
  const isTall = (p: Product) => (p.dimensions?.height_cm ?? 0) >= TALL_FROM_CM;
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
      <span className="block whitespace-nowrap font-bk-display text-[17px] font-bold leading-[1.6] tabular-nums text-bk-primary lg:text-[23px]">
        <bdi>{price.amount}</bdi> <span className="font-bk-body text-[10.5px] font-medium">{price.currency}</span>
      </span>
    </span>
  );
}

function Height({ product, locale }: { product: Product; locale: LocaleCode }) {
  const h = product.dimensions?.height_cm;
  if (!h) return null;
  return (
    <span className="mb-2 block text-center font-bk-body text-[12px] font-medium tabular-nums text-bk-ink-soft">
      <bdi>{h}</bdi> {locale === "en" ? "cm" : "سم"}
    </span>
  );
}

function CounterShelf({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { locale } = ctx.runtime;
  const pool = showable(ctx.products);
  const chosen = props.product_ids.flatMap((id) => pool.find((p) => p.id === id) ?? []);
  const products = (chosen.length > 0 ? chosen : pool).slice(0, 12);
  if (products.length < 3) return null;
  const heading = resolveI18n(props.heading_i18n, locale).trim();
  const sub = resolveI18n(props.subheading_i18n, locale).trim();
  // «At their real size» is only said when the sizes are there to show it.
  const sized = products.filter((p) => p.dimensions?.height_cm).length >= Math.ceil(products.length / 2);
  return (
    <section className={cn("en-kitchen bg-bk-surface pt-14 lg:pt-24", flow(locale))}>
      <Paint look="enamel" css={ENAMEL_PARTS} />
      {sized && (
        <div className="px-5 text-center">
          {heading && (
            <h2 data-i18n-field="heading_i18n" className="text-balance font-bk-display text-[40px] font-bold leading-[1.4] text-bk-primary lg:text-[68px]">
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
      <div className="mt-8 bg-bk-surface overflow-x-auto overscroll-x-contain [scrollbar-width:none] lg:mt-12">
        <div className="mx-auto w-max min-w-full">
          <div className="flex items-end justify-center gap-6 px-6 lg:gap-10 lg:px-12">
            {layoutKitchen(products).map((u) =>
              "tall" in u ? (
                <StoreLink key={u.tall.id} href={productHref(u.tall)} className="group block shrink-0">
                  <Height product={u.tall} locale={locale} />
                  <span
                    className="relative mx-auto block transition-transform duration-300 group-hover:-translate-y-1 motion-reduce:transition-none"
                    style={{ height: cm(u.tall.dimensions!.height_cm!), width: cm(u.tall.dimensions!.width_cm) }}
                  >
                    <Pic src={u.tall.image_url} alt="" sizes="320px" className="object-bottom" />
                  </span>
                </StoreLink>
              ) : (
                <div key={u.small[0].id} className="flex shrink-0">
                  {u.small.map((p) => {
                    const h = p.dimensions?.height_cm ?? PLAIN_CM;
                    const w = p.dimensions?.width_cm ?? PLAIN_CM;
                    // A shop's own photo of a product without a size: a tile as wide as the cupboard.
                    const tile = !p.dimensions && !isCutOut(p.image_url);
                    return (
                      <StoreLink key={p.id} href={productHref(p)} className="group flex w-[132px] flex-col justify-end lg:w-[200px]">
                        <Height product={p} locale={locale} />
                        <span
                          className={cn("relative mx-auto block max-w-full transition-transform duration-300 group-hover:-translate-y-1 motion-reduce:transition-none", tile && "aspect-square w-full overflow-hidden")}
                          style={tile ? undefined : { height: cm(h), width: cm(w) }}
                        >
                          <Pic src={p.image_url} alt="" sizes="220px" className="object-bottom" />
                        </span>
                        <span className="block h-2.5 bg-bk-primary lg:h-3.5" aria-hidden="true" />
                        <span className="en-door flex flex-col justify-center px-3" style={{ height: cm(CUPBOARD_CM) }}>
                          <span aria-hidden="true" className="mx-auto mb-3 h-3 w-3 rounded-full bg-bk-primary shadow-[0_2px_3px_rgb(0_0_0/0.3)]" />
                          <Tag product={p} locale={locale} />
                        </span>
                      </StoreLink>
                    );
                  })}
                </div>
              ),
            )}
          </div>
          <div className="en-floor h-[66px] w-full border-t-[3px] border-bk-primary lg:h-[88px]" aria-hidden="true" />
          <div className="flex justify-center gap-6 px-6 pt-4 lg:gap-10 lg:px-12">
            {layoutKitchen(products).map((u) =>
              "tall" in u ? (
                <StoreLink key={u.tall.id} href={productHref(u.tall)} tabIndex={-1} aria-hidden="true" className="grid shrink-0 place-items-start justify-center" style={{ width: cm(u.tall.dimensions!.width_cm) }}>
                  <Tag product={u.tall} locale={locale} className="w-[132px] lg:w-[200px]" />
                </StoreLink>
              ) : (
                <span key={u.small[0].id} aria-hidden="true" className={cn("shrink-0", ["", "w-[132px] lg:w-[200px]", "w-[264px] lg:w-[400px]", "w-[396px] lg:w-[600px]"][u.small.length])} />
              ),
            )}
          </div>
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
  render: CounterShelf,
};

registerSection(definition);
export default definition;
