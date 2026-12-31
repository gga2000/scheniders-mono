// =====================================================================
// Section — scent_shelf
// =====================================================================
// A row of tall cards the shopper swipes through, each a perfume in its
// room. Two kinds:
//   • ranked — the shop's most ordered, by its own count of delivered
//     orders, each with its place drawn large. A shop with no count yet
//     shows no such shelf.
//   • close — the perfumes the shop picks (its newest when it picks none),
//     each with its notes from close and one line about the scent.
// A perfume without a room shows its own photo.
// =====================================================================

import type { CSSProperties } from "react";
import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../_schema";
import { registerSection } from "../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../_types";
import { pickedProducts, picksFrom } from "../../helpers/picked-products";
import { readsRtl } from "../../helpers/reading";
import { StoreLink } from "../../helpers/store-context";
import type { Product } from "../../types";
import { Caption, Flag } from "./cards";
import { GoIcon } from "./icons";
import { CARDS_CSS } from "./home.styles";
import { byRank, cropAround, cropTo, perfumeOf, type Crop } from "./perfume";
import { Photo } from "./photo";
import { PLAIN_WALL, cardRoomsSchema, roomOf, type CardRoom } from "./room";
import { COLUMN, COLUMN_CSS } from "./unit";
import { word } from "./words";

const schema = z.object({
  /** Each perfume's room, by its address in the shop. The look sets them; the editor shows no control. */
  rooms: cardRoomsSchema.describe("system"),
  heading_i18n: i18nStringSchema,
  kind: z.enum(["ranked", "close"]),
  /** The perfumes of a `close` shelf, in their order; the newest when empty. */
  product_ids: z.array(z.string()).max(8),
  count: z.number().int().min(2).max(8),
  /** A word in the corner of every card of a `close` shelf: «جديد». */
  flag_i18n: i18nStringOptional,
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  rooms: {},
  heading_i18n: { ar: "جديد عندنا", en: "New in" },
  kind: "close",
  product_ids: [],
  count: 4,
  flag_i18n: { ar: "", en: "" },
};

/** A length on the 390 wide page, in an inline style. */
const u = (n: number) => `calc(${n.toFixed(1)}*var(--u))`;
const placed = ({ width, left, top }: Crop): CSSProperties => ({ width: u(width), left: u(-left), top: u(-top) });

const RANKED = { w: 252, h: 396, foot: 96, zoom: 1.16, sizes: "(min-width:430px) 322px, 75vw" };
const CLOSE = { w: 308, h: 430, at: 0.66, stand: 0.56, zoom: 1.42, foot: 118, sizes: "(min-width:430px) 482px, 112vw" };

const newestFirst = (products: readonly Product[]) => [...products].sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));

function CardPhoto({ product, room, close }: { product: Product; room: CardRoom | null; close: boolean }) {
  if (!room) return product.image_url ? <Photo src={product.image_url} sizes={RANKED.sizes} className="rh-fill" /> : null;
  if (close) {
    const near = room.close_photo;
    const crop = near ? cropAround(CLOSE.at, CLOSE.w, CLOSE.h, CLOSE.stand, CLOSE.zoom) : cropTo(room.ends, CLOSE.w, CLOSE.h, CLOSE.foot, 1.16);
    return <Photo src={near ?? room.photo} sizes={CLOSE.sizes} style={placed(crop)} />;
  }
  return <Photo src={room.photo} sizes={COLUMN} style={placed(cropTo(room.ends, RANKED.w, RANKED.h, RANKED.foot, RANKED.zoom))} />;
}

function ScentShelfRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const ar = rtl ? " rh-ar" : "";
  const ranked = props.kind === "ranked";
  const from = ranked
    ? byRank(ctx.products).filter((p) => p.bestseller_rank != null)
    : props.product_ids.length > 0
      ? pickedProducts(props.product_ids, ctx)
      : newestFirst(ctx.products);
  const shown = from.slice(0, props.count);
  if (shown.length === 0) return null;
  const heading = resolveI18n(props.heading_i18n, locale);
  const flag = resolveI18n(props.flag_i18n, locale);

  return (
    <div className="rh" data-reads={rtl ? "rtl" : "ltr"}>
      <style href="bk-rh-column" precedence="bk-sections">
        {COLUMN_CSS}
      </style>
      <style href="bk-rh-cards" precedence="bk-sections">
        {CARDS_CSS}
      </style>
      <section className="rh-sec">
        <div className={`rh-sec-top${ar}`}>
          <h2>{heading}</h2>
          {shown.length > 1 && <span>{word("swipe", locale)}</span>}
        </div>
        <div className={`rh-shelf${ar}`}>
          {shown.map((product, i) => {
            const room = roomOf<CardRoom>(props.rooms, product);
            const perfume = perfumeOf(product, locale);
            const line = room ? resolveI18n(room.line_i18n, locale) : "";
            return (
              <StoreLink
                key={product.id}
                href={perfume.href}
                className={ranked ? "rh-card rh-bc" : "rh-card rh-nc"}
                style={{ "--wm": room?.wall[1] ?? PLAIN_WALL[1] } as CSSProperties}
                aria-label={perfume.name}
              >
                <CardPhoto product={product} room={room} close={!ranked} />
                {ranked ? (
                  <>
                    <span className="rh-rk">{i + 1}</span>
                    {perfume.percent !== null && (
                      <span className="rh-off">
                        {word("off", locale)} <span className="rh-num">{perfume.percent}%</span>
                      </span>
                    )}
                    <Caption perfume={perfume} />
                  </>
                ) : (
                  <>
                    {flag && <Flag fresh>{flag}</Flag>}
                    <Caption
                      perfume={perfume}
                      line={line}
                      end={
                        <span className="rh-go">
                          <GoIcon />
                        </span>
                      }
                    />
                  </>
                )}
              </StoreLink>
            );
          })}
        </div>
      </section>
    </div>
  );
}

const definition: SectionDefinition<Props> = {
  type: "scent_shelf",
  category: "products",
  name: { en: "Scent shelf", ar: "رف العطور" },
  description: {
    en: "A row of tall cards to swipe: your most ordered perfumes with their place drawn large, or the ones you pick with their notes from close. Each stands in its room photo where it has one.",
    ar: "صف كارتات طويلة ينسحب: أكثر عطورك طلباً ورقم ترتيب كل واحد مرسوم بالكبير، أو العطور اللي تختارها ويا مكوناتها من قريب. كل عطر يوكف بصورة غرفته إذا إله وحدة.",
  },
  thumbnail: "/sections/scent_shelf.svg",
  valid_on: ["home", "category", "about"],
  schema,
  defaultProps,
  picks: picksFrom("product_ids"),
  render: ScentShelfRender,
};

registerSection(definition);
export default definition;
