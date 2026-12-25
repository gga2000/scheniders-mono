// =====================================================================
// Section — room_walk
// =====================================================================
// The shop as a house. One room fills the screen, its name written large on
// the empty part of the wall and two pieces with their prices on the
// skirting under it. Scrolling opens a door in the back wall and the
// shopper walks through it into the next room; a small floor plan in the
// corner shows which room they are in and jumps to any other.
//
// Real only: the pieces and prices are the store's own products, taken from
// the room's category when it is set, otherwise spread over the rooms in
// the store's order. A room with no photo keeps its name on a plain wall.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import { liveProducts, toTile } from "../shell/product-tile";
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
    { name_i18n: { ar: "غرفة المعيشة", en: "Living room", ku: "ژووری دانیشتن" }, image_url: photo("living"), wide_image_url: photo("living-wide"), wall: "light", text_side: "end", category_slug: "" },
    { name_i18n: { ar: "غرفة النوم", en: "Bedroom", ku: "ژووری نوستن" }, image_url: photo("bedroom"), wide_image_url: photo("bedroom-wide"), wall: "dark", text_side: "start", category_slug: "" },
    { name_i18n: { ar: "غرفة الطعام", en: "Dining room", ku: "ژووری نانخواردن" }, image_url: photo("dining"), wide_image_url: photo("dining-wide"), wall: "light", text_side: "end", category_slug: "" },
  ],
  link_label_i18n: { ar: "شوف القطع", en: "See the pieces", ku: "پارچەکان ببینە" },
  show_pieces: true,
};

/** Which pieces stand in which room: its category's, else the next ones along. */
export function furnishRooms(props: Props, ctx: SectionRenderContext): Product[][] {
  if (!props.show_pieces) return props.rooms.map(() => []);
  const live = liveProducts(ctx.products);
  return props.rooms.map((room, i) => {
    const category = room.category_slug && ctx.categories.find((c) => c.slug === room.category_slug);
    if (category) {
      const members = new Set(ctx.category_product_ids?.[category.id] ?? []);
      return live.filter((p) => members.has(p.id) || p.category_id === category.id).slice(0, PIECES);
    }
    return live.slice(i * PIECES, (i + 1) * PIECES);
  });
}

function RoomWalkRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const heading = resolveI18n(props.heading_i18n, locale);
  const pieces = furnishRooms(props, ctx);
  const rooms = props.rooms
    .map((room, i): WalkRoom => {
      const name = resolveI18n(room.name_i18n, locale);
      return {
        name,
        title: (i === 0 && heading) || name,
        tall: room.image_url,
        wide: room.wide_image_url,
        wall: room.wall,
        side: room.text_side === "start" ? "right" : "left",
        href: room.category_slug ? `/categories/${encodeURIComponent(room.category_slug)}` : "/products",
        linkLabel: resolveI18n(props.link_label_i18n, locale),
        pieces: (pieces[i] ?? []).map(toTile),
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
  thumbnail: "/sections/room_walk.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: RoomWalkRender,
};

registerSection(definition);
export default definition;
