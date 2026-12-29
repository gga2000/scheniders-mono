// =====================================================================
// Section — room_walk
// =====================================================================
// The shop as a house. One room fills the screen, its name written large on
// the empty part of the wall and two pieces with their prices on the
// skirting under it. Scrolling opens a door in the back wall and the
// shopper walks through it into the next room; a small floor plan in the
// corner shows which room they are in and jumps to any other.
//
// Real only: the pieces and prices are the store's own products. In a shop
// that sorts them into the rooms' categories each room shows its own; in one
// that doesn't, they are spread over the rooms in the store's order. A room
// with no photo keeps its name on a plain wall.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { liveProducts, toTile } from "../shell/product-tile";
import { stockedCategories } from "../shell/stocked-categories";
import type { WalkRoom } from "./room-walk.client";
import { RoomWalkClient } from "./room-walk.lazy";

const PIECES = 2;

const schema = z.object({
  heading_i18n: i18nStringOptional,
  rooms: z
    .array(
      z.object({
        name_i18n: i18nStringSchema,
        /** Tall photo for phones; its top third should be plain wall. */
        image_url: z.string().describe("image"),
        /** Wide photo for computers; the tall one when empty. */
        wide_image_url: z.string().describe("image"),
        /** Whether the wall in the photo is light or dark, for the words on it. */
        wall: z.enum(["light", "dark"]),
        /** The empty side of the wide photo, where the words go. A photo does
         *  not turn round with the language: start is its right, end its left. */
        text_side: z.enum(["start", "end"]),
        category_slug: z.string(),
      }),
    )
    .max(4),
  link_label_i18n: i18nStringOptional,
  show_pieces: z.boolean(),
});

export type Props = z.infer<typeof schema>;

const photo = (name: string) => `/example-products/looks/t4_dar/room-${name}.webp`;

const defaultProps: Props = {
  heading_i18n: { ar: "تمشّى ببيتنا", en: "Walk through our house", ku: "بە ماڵەکەماندا بگەڕێ" },
  rooms: [
    { name_i18n: { ar: "غرفة الكعدة", en: "Living room", ku: "ژووری دانیشتن" }, image_url: photo("living"), wide_image_url: photo("living-wide"), wall: "light", text_side: "end", category_slug: "living-room" },
    { name_i18n: { ar: "غرفة النوم", en: "Bedroom", ku: "ژووری نوستن" }, image_url: photo("bedroom"), wide_image_url: photo("bedroom-wide"), wall: "dark", text_side: "start", category_slug: "bedroom" },
    { name_i18n: { ar: "السفرة", en: "Dining room", ku: "ژووری نانخواردن" }, image_url: photo("dining"), wide_image_url: photo("dining-wide"), wall: "light", text_side: "end", category_slug: "dining" },
  ],
  link_label_i18n: { ar: "شوف القطع", en: "See the pieces", ku: "پارچەکان ببینە" },
  show_pieces: true,
};

/** Each room with the pieces that stand in it and where its link goes. Once
 *  one room has goods of its own the others wait for theirs: a chair is not
 *  said to belong in the bedroom. */
export function furnishRooms(rooms: Props["rooms"], ctx: SectionRenderContext) {
  const everything = "/products";
  const stocked = stockedCategories(ctx);
  const shelves = rooms.map((room) => stocked.find(({ category }) => category.slug === room.category_slug));
  const sorted = shelves.some(Boolean);
  const live = liveProducts(ctx.products);
  return rooms.map((room, i) => ({
    ...room,
    href: shelves[i]?.href ?? everything,
    pieces: sorted ? (shelves[i]?.products.slice(0, PIECES) ?? []) : live.slice(i * PIECES, (i + 1) * PIECES),
  }));
}

function RoomWalkRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const heading = resolveI18n(props.heading_i18n, locale);
  const rooms = furnishRooms(props.rooms, ctx)
    .map((room, i): WalkRoom => {
      const name = resolveI18n(room.name_i18n, locale);
      return {
        name,
        title: (i === 0 && heading) || name,
        tall: room.image_url,
        wide: room.wide_image_url,
        wall: room.wall,
        side: room.text_side === "start" ? "right" : "left",
        href: room.href,
        linkLabel: resolveI18n(props.link_label_i18n, locale),
        pieces: props.show_pieces ? room.pieces.map(toTile) : [],
      };
    })
    .filter((room) => room.title);
  if (rooms.length === 0) return null;
  return <RoomWalkClient rooms={rooms} locale={locale} />;
}

const definition: SectionDefinition<Props> = {
  type: "room_walk",
  category: "hero",
  name: { en: "Walk through the rooms", ar: "جولة بالغرف" },
  description: {
    en: "One room fills the screen; scrolling opens a door into the next, with a small floor plan and two pieces with prices in each.",
    ar: "غرفة تملي الشاشة، وكلما ينزل الزبون تنفتح باب للغرفة الجاية، ويا خريطة صغيرة للبيت وقطعتين بسعرهن بكل غرفة.",
  },
  showsWhen: { en: "Needs a room with a name.", ar: "يحتاج غرفة وحدة عالأقل بيها اسم." },
  thumbnail: "/sections/room_walk.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: RoomWalkRender,
};

registerSection(definition);
export default definition;
