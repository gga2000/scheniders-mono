// =====================================================================
// Section — counter_shelf
// =====================================================================
// A kitchen seen from the front, drawn to scale: the tall appliances stand
// on the floor and the small ones on cupboards 90 cm high, every one at its
// real height beside the others, from the size the merchant entered. Where
// they leave the wall free, cupboards run on to the window's edge. Only
// products with a size stand in it, two of them at the least: with one there
// is nothing to see it beside.
// =====================================================================

import { z } from "zod";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import { shownSize, type DrawnSize } from "../../../helpers/fit-scale";
import { formatPriceParts } from "../../../helpers/format";
import { pickedProducts, picksFrom } from "../../../helpers/picked-products";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { flow, productHref, showable, shownName } from "../kit";
import { Paint } from "../paint";
import { ENAMEL_PARTS, ROOM } from "./css";
import { Piece } from "./piece";
import { cm, Cupboards, DOOR_CM, END_CM, MOST_DOORS, runWidth, TALL_FROM_CM, WORKTOP_CM } from "./room";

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

/** The size a product is drawn at: its own, or its first size option's. */
const sizeOf = (p: Product) => shownSize(p, undefined)?.size ?? null;

interface Sized {
  product: Product;
  size: DrawnSize;
}
type Unit = { tall: Sized } | { small: Sized[] };

/** A piece wider than a door stands over two of them. */
const doorsFor = ({ size }: Sized) => Math.min(MOST_DOORS, Math.max(1, Math.ceil((size.width_cm - 4) / DOOR_CM)));

/** Tall, cupboards, tall, cupboards… so no two big ones block the view. */
export function layoutKitchen(pieces: Sized[]): Unit[] {
  const tall = pieces.filter((p) => p.size.height_cm >= TALL_FROM_CM);
  const small = pieces.filter((p) => p.size.height_cm < TALL_FROM_CM);
  const per = Math.max(1, Math.min(3, Math.ceil(small.length / Math.max(1, tall.length))));
  const units: Unit[] = [];
  while (tall.length > 0 || small.length > 0) {
    const t = tall.shift();
    if (t) units.push({ tall: t });
    const run: Sized[] = [];
    let doors = 0;
    while (small.length > 0 && run.length < per && (run.length === 0 || doors + doorsFor(small[0]) <= MOST_DOORS)) {
      doors += doorsFor(small[0]);
      run.push(small.shift()!);
    }
    if (run.length > 0) units.push({ small: run });
  }
  return units;
}

function Name({ product, locale, className, priceClassName }: { product: Product; locale: LocaleCode; className?: string; priceClassName?: string }) {
  const price = formatPriceParts(product.price, locale);
  return (
    <span className={cn("block text-center", className)}>
      <span className="line-clamp-2 text-balance font-bk-body text-[13px] font-semibold leading-[1.5] lg:text-[16px]">{shownName(product)}</span>
      <span className={cn("block whitespace-nowrap font-bk-display text-[18px] font-bold leading-[1.6] tabular-nums lg:text-[24px]", priceClassName)}>
        <bdi>{price.amount}</bdi> <span className="font-bk-body text-[10.5px] font-medium lg:text-[12px]">{price.currency}</span>
      </span>
    </span>
  );
}

function Height({ cm: height, locale }: { cm: number; locale: LocaleCode }) {
  return (
    <span className="mx-auto mb-2 block w-fit rounded-full bg-[#fffaf0] px-2.5 pb-0.5 font-bk-body text-[12px] font-semibold tabular-nums leading-[1.7] text-[#2b130d] lg:mb-3 lg:px-3 lg:text-[14px]">
      <bdi>{height}</bdi> {locale === "en" ? "cm" : "سم"}
    </span>
  );
}

/** The room a unit takes, in centimetres: a run with its two ends, or a tall piece with a little air, never less than a door. */
const unitWidth = (u: Unit) => ("tall" in u ? Math.max(DOOR_CM, u.tall.size.width_cm) + 5 : runWidth(u.small.reduce((n, p) => n + doorsFor(p), 0)));

const LIFT = "mx-auto transition-transform duration-300 group-hover:-translate-y-1 motion-reduce:transition-none";
/** Free wall at either end of the kitchen, and over its tallest piece. */
const SIDE_CM = 4;
/** On a phone with room to spare, so much more at either end, for the cupboards that go on there. */
const MORE_CM = 16;
const HEADROOM = "pt-[calc(var(--cm)*18)]";

/** From end to end, in centimetres. */
const lengthOf = (units: readonly Unit[]) => units.reduce((n, u) => n + unitWidth(u), 2 * SIDE_CM);

/** Half of a price under its piece, on a phone. */
const WORDS_CM = 22;
const PHONE_CM = 190;

/** How much of the kitchen a phone shows, in centimetres: about PHONE_CM. All of
 *  it where that is enough, with the cupboards beside it where they have room;
 *  else its edge cuts through a piece or a cupboard, so the kitchen is seen to go
 *  on, and never through a price: half a price reads as another one. */
export function seenOnPhone(units: readonly Unit[]): number {
  const all = lengthOf(units);
  const most = PHONE_CM + 15;
  if (all <= most) return all + 2 * MORE_CM > most ? all : Math.max(all + 2 * MORE_CM, PHONE_CM - 20);
  let at = SIDE_CM;
  const drawn: [number, number][] = [];
  const words: number[] = [];
  for (const u of units) {
    const width = unitWidth(u);
    if ("tall" in u) {
      const half = u.tall.size.width_cm / 2;
      words.push(at + width / 2);
      drawn.push([at + width / 2 - half, at + width / 2 + half]);
    } else {
      drawn.push([at, at + width]);
      let door = at + (width - u.small.reduce((n, p) => n + doorsFor(p), 0) * DOOR_CM) / 2;
      for (const p of u.small) {
        const room = doorsFor(p) * DOOR_CM;
        words.push(door + room / 2);
        door += room;
      }
    }
    at += width;
  }
  const near = Array.from({ length: 37 }, (_, i) => PHONE_CM + (i % 2 ? 1 : -1) * Math.ceil(i / 2));
  const clear = near.filter((edge) => words.every((middle) => Math.abs(edge - middle) >= WORDS_CM));
  return clear.find((edge) => drawn.some(([from, to]) => edge > from + 4 && edge < to - 4)) ?? clear[0] ?? PHONE_CM;
}

/** The kitchen goes on past its first and its last piece, as far as the window
 *  does: a little wall beside a machine, then cupboards. Those beside a run of
 *  cupboards close up with it. */
function GoesOn({ at, beside }: { at: "start" | "end"; beside: Unit }) {
  const closed = "small" in beside;
  return (
    <span
      aria-hidden="true"
      className="relative row-start-1 self-stretch overflow-x-clip"
      style={{ gridColumn: at === "start" ? 1 : -2, [at === "start" ? "marginInlineEnd" : "marginInlineStart"]: closed ? cm(-END_CM) : undefined }}
    >
      <span className="en-run !bottom-0" style={{ [at === "start" ? "insetInlineEnd" : "insetInlineStart"]: closed ? 0 : cm(SIDE_CM) }} />
    </span>
  );
}

/** On the floor, its price under it once the floor is drawn. */
function Tall({ piece: { product, size }, locale, column }: { piece: Sized; locale: LocaleCode; column: number }) {
  return (
    <>
      <StoreLink href={productHref(product)} className={cn("group relative z-[1] row-start-1 block", HEADROOM)} style={{ gridColumn: column, width: cm(unitWidth({ tall: { product, size } })) }}>
        <Height cm={size.height_cm} locale={locale} />
        <Piece src={product.image_url!} width={size.width_cm} height={size.height_cm} sizes="320px" className={LIFT} />
      </StoreLink>
      <StoreLink href={productHref(product)} tabIndex={-1} aria-hidden="true" className="row-start-3 self-start justify-self-center pt-4" style={{ gridColumn: column }}>
        <Name product={product} locale={locale} className="w-[calc(var(--cm)*62)] text-bk-ink" priceClassName="text-bk-primary-text" />
      </StoreLink>
    </>
  );
}

/** On the worktop, its name on the cupboard door under it. */
function OnCupboard({ piece, locale }: { piece: Sized; locale: LocaleCode }) {
  const { product, size } = piece;
  return (
    <StoreLink href={productHref(product)} className="group relative flex flex-col justify-end" style={{ width: cm(doorsFor(piece) * DOOR_CM) }}>
      <Height cm={size.height_cm} locale={locale} />
      <Piece src={product.image_url!} width={size.width_cm} height={size.height_cm} sizes="220px" className={LIFT} />
      <span className="grid place-items-center px-[calc(var(--cm)*6)] pb-[calc(var(--cm)*8)] text-[#2b130d]" style={{ height: cm(WORKTOP_CM) }}>
        <Name product={product} locale={locale} className="mx-auto max-w-[180px]" />
      </span>
    </StoreLink>
  );
}

function CounterShelf({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { locale } = ctx.runtime;
  const chosen = showable(pickedProducts(props.product_ids, ctx));
  const pieces = (chosen.length > 0 ? chosen : showable(ctx.products))
    .flatMap((product): Sized[] => {
      const size = sizeOf(product);
      return size ? [{ product, size }] : [];
    })
    .slice(0, 12);
  if (pieces.length < 2) return null;
  const heading = resolveI18n(props.heading_i18n, locale).trim();
  const sub = resolveI18n(props.subheading_i18n, locale).trim();
  const units = layoutKitchen(pieces);
  // On a computer the whole kitchen shows at once, as long as it can still be read.
  const fit = Math.ceil(lengthOf(units));
  return (
    <section className={cn("en-kitchen bg-bk-surface pt-14 lg:pt-24", flow(locale))} style={{ ["--fit" as string]: fit, ["--seen" as string]: seenOnPhone(units) }}>
      <Paint look="enamel" css={ENAMEL_PARTS} />
      <Paint look="enamel-room" css={ROOM} />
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
      {/* No ground of its own: on a phone of 1.5 or 2.6 dots a pixel its lower edge would show as a hair-thin line. */}
      <div className="mt-8 overflow-x-auto overscroll-x-contain [scrollbar-width:none] lg:mt-12">
        {/* A column to a unit, between two that take what is left: the pieces before their wall, the floor under all of them, the prices. */}
        <div className="grid w-max min-w-full items-end" style={{ gridTemplateColumns: `minmax(${cm(SIDE_CM)},1fr) repeat(${units.length},auto) minmax(${cm(SIDE_CM)},1fr)` }}>
          <div className="en-tiles row-start-1 self-stretch" style={{ gridColumn: "1 / -1" }} aria-hidden="true" />
          <GoesOn at="start" beside={units[0]} />
          <GoesOn at="end" beside={units[units.length - 1]} />
          {units.map((u, i) =>
            "tall" in u ? (
              <Tall key={u.tall.product.id} piece={u.tall} locale={locale} column={i + 2} />
            ) : (
              <div key={u.small[0].product.id} className={cn("row-start-1 grid items-end justify-items-center *:col-start-1 *:row-start-1", HEADROOM)} style={{ gridColumn: i + 2 }}>
                <Cupboards doors={u.small.reduce((n, p) => n + doorsFor(p), 0)} />
                <div className="relative z-[1] flex items-end">
                  {u.small.map((p) => (
                    <OnCupboard key={p.product.id} piece={p} locale={locale} />
                  ))}
                </div>
              </div>
            ),
          )}
          <div className="en-ground row-start-2" style={{ gridColumn: "1 / -1" }} aria-hidden="true" />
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
  showsWhen: { en: "Needs 2 products with a photo, a width and a height.", ar: "يحتاج منتجين على كل واحد صورة وعرض وارتفاع.", at: "products" },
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
