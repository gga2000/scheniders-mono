// =====================================================================
// A perfume's room
// =====================================================================
// Every perfume of this look stands in a room of one colour: a photo of the
// bottle with its notes at its foot, and the colours of that photo's wall and
// floor, which the page carries on around it. A perfume with three more
// photos of the same room, each with other notes at its foot, gets the
// journey: the camera moves in and the notes change with the hour.
// What a shop says about one perfume lives here, by the product's address.
// =====================================================================

import { z } from "zod";
import { i18nStringOptional, i18nStringSchema, urlString } from "../../_schema";
import type { Product } from "../../types";

const colour = z.string().regex(/^#[0-9a-f]{6}$/i);
/** Left edge, middle, right edge of the photo. */
const band = z.tuple([colour, colour, colour]);
/** A part of the photo's height or width, from its top or left. */
const part = z.number().min(0).max(1);

/** Words of a real review, shown only while a review by that buyer still holds them word for word. */
const quote = z.object({ text: z.string().min(3).max(260), author: z.string().min(1).max(60) });

const act = z.object({
  /** The same room, with the notes of this hour. */
  photo: urlString,
  line_i18n: i18nStringSchema,
  /** Each note's name, at its place in the photo (percent of its width and height). */
  tags: z.array(z.object({ label_i18n: i18nStringSchema, x: z.number().min(0).max(100), y: z.number().min(0).max(100) })).max(5),
});

const scene = z.object({
  /** What shows before the clip plays, and where there is none. */
  photo: urlString,
  /** A few silent seconds that play over and over. */
  clip: urlString.optional(),
  heading_i18n: i18nStringSchema,
  notes_i18n: i18nStringSchema,
  /** The hour on the clock while it shows, in minutes after midnight. */
  from: z.number().int().min(0).max(1439),
  to: z.number().int().min(0).max(1439),
});

export const roomSchema = z.object({
  photo: urlString,
  wall: band,
  floor: band,
  /** The room is light: its words are dark. */
  light: z.boolean().optional(),
  /** Where the bottle's cap begins and where its notes end. */
  cap: part,
  ends: part,
  /** The name over the bottle, line by line; left out, the product's own. */
  title_i18n: i18nStringOptional,
  /** Its letters' size on the 390 wide page. */
  title_size: z.number().min(24).max(72).optional(),
  /** The small line over the name: the maker's name for it, its size. */
  eyebrow: z.string().max(60).optional(),
  size_i18n: i18nStringOptional,
  /** Where the discount stands on the photo. */
  sticker: z.tuple([part, part]).optional(),
  /** In a card or a tile: one line about the scent, and where the photo is held. */
  line_i18n: i18nStringOptional,
  hold: z.tuple([z.number().min(0).max(100), z.number().min(0).max(100)]).optional(),
  /** The same room from close, its notes filling the picture: what the card of a new arrival shows. */
  close_photo: urlString.optional(),
  acts: z.array(act).length(3).optional(),
  summary_i18n: i18nStringOptional,
  summary_line_i18n: i18nStringOptional,
  /** The well-known scent it follows. */
  inspired_by: z.string().max(60).optional(),
  /** What the button under the summary asks. */
  next_i18n: i18nStringOptional,
  trail: z
    .object({
      photo: urlString,
      wall: band,
      floor: band,
      /** The shop's own scores out of five. */
      meters: z.array(z.object({ label_i18n: i18nStringSchema, score: z.number().int().min(0).max(5) })).max(3),
      quote: quote.optional(),
      short_quote: quote.optional(),
    })
    .optional(),
  /** The bottle alone, and beside its box. */
  alone_photo: urlString.optional(),
  box_photo: urlString.optional(),
  /** What the box photo points at: a word, where its pin stands across the photo (percent), how far down the
   *  chapter it starts and how long its stem is (both on the 390 wide page). */
  box_pins: z
    .array(z.object({ label_i18n: i18nStringSchema, x: z.number().min(0).max(100), top: z.number().min(0).max(300), stem: z.number().min(8).max(80) }))
    .max(3)
    .optional(),
  praise: z.array(quote).max(3).optional(),
  box_quotes: z.array(quote).max(3).optional(),
  price_quote: quote.optional(),
  day: z.array(scene).length(3).optional(),
});

export type Room = z.infer<typeof roomSchema>;
export type RoomQuote = z.infer<typeof quote>;

export const roomsSchema = z.record(z.string(), roomSchema);

/** What the home page needs of a room: the photo, its colours and where the bottle stands in it. */
export const cardRoomSchema = roomSchema.pick({ photo: true, wall: true, floor: true, light: true, cap: true, ends: true, line_i18n: true, close_photo: true });
export type CardRoom = z.infer<typeof cardRoomSchema>;
export const cardRoomsSchema = z.record(z.string(), cardRoomSchema);

/** The room the shop gave this perfume, by its address or its id. */
export function roomOf<R>(rooms: Record<string, R>, product: Pick<Product, "id" | "slug">): R | null {
  for (const key of [product.slug, product.id]) if (key && Object.hasOwn(rooms, key)) return rooms[key] ?? null;
  return null;
}

/** The colours a part of the page takes from a room. */
export function roomColours(room: Pick<Room, "wall" | "floor" | "light">): Record<string, string> {
  const [wl, wm, wr] = room.wall;
  const [fl, fm, fr] = room.floor;
  return {
    "--wl": wl,
    "--wm": wm,
    "--wr": wr,
    "--fl": fl,
    "--fm": fm,
    "--fr": fr,
    "--on": room.light ? "#1d1715" : "#fff",
    "--glass": room.light ? "rgba(29,23,21,.14)" : "rgba(29,23,21,.2)",
  };
}

/** A room for a product the shop has not given one: its own photo is not a
 *  room photo, so the page stands on the shop's second colour. */
export const PLAIN_WALL: Room["wall"] = ["#2b2320", "#332a26", "#3a302b"];
