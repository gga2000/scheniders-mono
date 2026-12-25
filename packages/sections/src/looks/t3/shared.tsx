// Pieces every t3 look draws with: the shop's photo, its price, the way
// into the cart from a card, and how a section finds its products. Server
// safe: no hooks here.

import Image, { getImageProps } from "next/image";
import type { LocaleCode } from "@scheniders/shared";
import type { SectionRenderContext } from "../../_types";
import type { Product } from "../../types";
import { CatalogCardAdd } from "../../helpers/catalog-card-add";
import { discountPercent, formatPercent, formatPriceParts } from "../../helpers/format";
import { isOptimizableImageHost } from "../../helpers/image";
import { MaterialIcon } from "../../helpers/primitives";
import { matchesQuery } from "../../helpers/product-search";
import { cardName } from "../../helpers/product-name";
import { readsRtl } from "../../helpers/reading";
import { unitsLeft } from "../../helpers/stock";
import { StoreLink } from "../../helpers/store-context";
import { cn, PRESSABLE } from "../../helpers/utils";

/** The look's own words. Kurdish falls back to Arabic, as the store does. */
export const say = (locale: LocaleCode, ar: string, en: string) => (locale === "en" ? en : ar);

export const productHref = (p: Pick<Product, "id" | "slug">) => `/products/${encodeURIComponent(p.slug ?? p.id)}`;
export const searchHref = (q: string) => `/search?q=${encodeURIComponent(q)}`;

/** One short line about the product: the merchant's own, else the first
 *  sentence of the description when it is short enough to be one. */
export function cardLine(p: Pick<Product, "short_description" | "description">): string {
  const own = p.short_description?.trim();
  if (own) return own;
  const first = (p.description ?? "").trim().split(/[.\n؟!]/)[0]?.trim() ?? "";
  return first.length <= 64 ? first : "";
}

/** A photo that fills its box; the box gives the size. */
export function FillPhoto({
  src,
  alt = "",
  sizes,
  priority = false,
  className,
}: {
  src: string;
  alt?: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      priority={priority}
      unoptimized={!src.startsWith("/") && !isOptimizableImageHost(src)}
      className={cn("object-cover", className)}
    />
  );
}

/** A scene that fills its box: the tall photo on a phone, the wide one on a
 *  computer. Only the one that shows is downloaded. */
export function ScenePhoto({
  src,
  wide,
  wideFrom = 1024,
  priority = false,
  className,
}: {
  src: string;
  wide?: string;
  /** The window width, in pixels, from which the wide photo shows. */
  wideFrom?: number;
  priority?: boolean;
  className?: string;
}) {
  const of = (url: string) =>
    getImageProps({
      src: url,
      alt: "",
      fill: true,
      sizes: "100vw",
      priority,
      unoptimized: !url.startsWith("/") && !isOptimizableImageHost(url),
    }).props;
  const tall = of(src);
  const broad = wide ? of(wide) : null;
  return (
    <picture>
      {broad && <source media={`(min-width:${wideFrom}px)`} srcSet={broad.srcSet ?? broad.src} sizes="100vw" />}
      <img {...tall} alt="" className={cn("object-cover", className)} />
    </picture>
  );
}

const isExample = (url: string) => url.startsWith("/example-products/");

/** A photo we shot for one of the looks: tall, with room for words. */
export const isLookPhoto = (url: string) => url.startsWith("/example-products/looks/");

/** A hairline inside a photo's box, so a product shot on white still has an
 *  edge on a light page. */
export const PHOTO_EDGE =
  "after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:ring-1 after:ring-inset after:ring-bk-ink/[.07] after:content-['']";

/** The landscape photo that goes with a tall one. Our example landscape
 *  leaves with our example photo: a merchant who puts one photo of their
 *  own never keeps ours on computers. */
export const wideOf = (tall: string, wide: string | undefined) => (wide && isExample(wide) && !isExample(tall) ? "" : (wide ?? ""));

/** Where a photo would be: the first letter of the product's name. */
export function NameLetter({ name }: { name: string }) {
  return (
    <span
      aria-hidden="true"
      className="absolute inset-0 flex items-center justify-center font-bk-display text-6xl opacity-30"
    >
      {name.trim().charAt(0)}
    </span>
  );
}

/** The product's photo, or its name's first letter while it has none. */
export function ProductPhoto(props: { product: Product; sizes: string; priority?: boolean; className?: string }) {
  const { product, ...rest } = props;
  if (product.image_url) return <FillPhoto src={product.image_url} alt={product.name} {...rest} />;
  return <NameLetter name={cardName(product)} />;
}

/** The price, its currency set small, and the real old price beside it. */
export function LookPrice({
  product,
  locale,
  className,
  showOff = false,
}: {
  product: Pick<Product, "price" | "compare_at_price">;
  locale: LocaleCode;
  className?: string;
  /** Print the real saving in percent as well. */
  showOff?: boolean;
}) {
  const now = formatPriceParts(product.price, locale);
  const off = discountPercent(product.price, product.compare_at_price);
  return (
    <span
      className={cn(
        "flex flex-wrap items-baseline gap-x-2 tabular-nums [direction:ltr]",
        readsRtl(locale) ? "flex-row-reverse justify-start" : "",
        className,
      )}
    >
      <span className={cn("inline-flex items-baseline gap-1 whitespace-nowrap", readsRtl(locale) && "flex-row-reverse")}>
        <bdi>{now.amount}</bdi>
        <span className="text-[0.68em] font-normal opacity-[var(--look-unit,.75)]">{now.currency}</span>
      </span>
      {off !== null && (
        <s className="text-[0.76em] font-normal opacity-60">
          <bdi>{formatPriceParts(product.compare_at_price ?? 0, locale).amount}</bdi>
        </s>
      )}
      {off !== null && showOff && <span className="text-[0.76em] font-bold text-bk-danger">−{formatPercent(off, locale)}</span>}
    </span>
  );
}

/** The card's way to buy: the cart stepper, or the product's page when it
 *  is sold in colours or sizes, or the word for sold out. */
export function CardBuy({
  product,
  locale,
  onPhoto = false,
}: {
  product: Product;
  locale: LocaleCode;
  /** It rests on a photo, so its word needs a ground of its own. */
  onPhoto?: boolean;
}) {
  const left = unitsLeft(product);
  if (left <= 0) {
    return (
      <span
        className={cn(
          "inline-flex h-11 items-center rounded-full px-3 text-xs font-bold",
          onPhoto ? "bg-bk-primary text-bk-on-primary" : "border border-current opacity-70",
        )}
      >
        {say(locale, "خلص", "Sold out")}
      </span>
    );
  }
  if (product.sold_by_variant || product.box_slots) {
    return (
      <StoreLink
        href={productHref(product)}
        aria-label={say(locale, `اختار ${product.name}`, `Choose ${product.name}`)}
        className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-bk-primary text-bk-on-primary", PRESSABLE)}
      >
        <MaterialIcon name={readsRtl(locale) ? "arrow_back" : "arrow_forward"} className="text-xl" />
      </StoreLink>
    );
  }
  return <CatalogCardAdd product={product} maxQty={left} locale={locale} />;
}

/** «باقي 2» when the merchant's real stock is low. */
export function LowStock({ product, threshold, locale }: { product: Product; threshold?: number; locale: LocaleCode }) {
  const left = unitsLeft(product);
  if (!threshold || left <= 0 || left > threshold) return null;
  return <span className="text-xs font-bold text-bk-danger">{say(locale, `باقي ${left}`, `${left} left`)}</span>;
}

/** The merchant's picks in their order; the first ones a shopper can buy
 *  while nothing is picked (or a pick is gone). */
export function chooseProducts(ids: readonly string[], ctx: Pick<SectionRenderContext, "products">, limit: number): Product[] {
  const byId = new Map(ctx.products.map((p) => [p.id, p]));
  const picked = ids.map((id) => byId.get(id)).filter((p): p is Product => p !== undefined);
  if (picked.length > 0) return picked.slice(0, limit);
  return ctx.products.filter((p) => p.image_url && unitsLeft(p) > 0).slice(0, limit);
}

/** Whether a word leads anywhere. A page that loaded only part of the
 *  catalogue cannot say no, so there every word counts. */
export function hasMatch(word: string, ctx: Pick<SectionRenderContext, "products" | "products_partial" | "runtime">): boolean {
  return ctx.products_partial === true || ctx.products.some((p) => matchesQuery(p, word, ctx.runtime.locale));
}

/** Which way a name set letter by letter runs: by its own script, whatever
 *  language the page is in. */
export const spelledRtl = (word: string) => /[\u0590-\u08ff]/.test(word);

/** What a client half needs of a product: nothing else reaches the page. */
export interface SlimProduct {
  id: string;
  href: string;
  name: string;
  line: string;
  price: number;
  compare: number | null;
  image: string | null;
  /** Can go in the cart from here: in stock and sold as one thing. */
  quick: boolean;
  price_tiers?: Product["price_tiers"];
}

export function slim(p: Product): SlimProduct {
  return {
    id: p.id,
    href: productHref(p),
    name: cardName(p),
    line: cardLine(p),
    price: p.price,
    compare: p.compare_at_price ?? null,
    image: p.image_url ?? null,
    quick: unitsLeft(p) > 0 && !p.sold_by_variant && !p.box_slots,
    ...(p.price_tiers ? { price_tiers: p.price_tiers } : {}),
  };
}
