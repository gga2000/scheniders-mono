// =====================================================================
// «اطلبوا سوا»: one basket several people fill, each from their own phone
// =====================================================================
// One person starts it from their cart and sends its link, <store>/g/<code>.
// Whoever opens it adds from their own phone, and one of them orders it all:
// one delivery, paid once at the door.
//
// While a phone is in the basket, its cart is its part of it: every button
// that adds to the cart adds to the basket, and the cart page changes it. The
// phone sends that cart to the store as it changes, products and quantities
// only. The page and the order price everybody's parts together, so a
// quantity price counts what all of them took.
// =====================================================================

import { z } from "zod";
import { cartLineKey, MAX_BOX_SLOTS } from "./box-fill";
import { greetingName } from "./greeting-name";
import type { LocaleCode } from "./types/store-config-v2";
import { hashToBucket } from "./types/store-config-v2-resolver";

/** How long a basket stays from the last change to it. */
export const GROUP_BASKET_DAYS = 3;
/** The database holds it to this too. */
export const GROUP_BASKET_PEOPLE = 12;

/** The page's path under the store's address. */
export const groupBasketPath = (code: string) => `/g/${code}`;
/** The link preview's picture; its address changes with the basket, because WhatsApp and the CDN keep what they fetched. */
export const groupPicturePath = (code: string, mark: string) => `/share-picture/group/${code}/${mark}`;
/** The key of the order a person makes of a basket as it stood at `version`: once the basket was ordered or changed, the database stops the order. */
export const groupOrderKey = (basketId: string, personId: string, version: number) => `group:${basketId}:${personId}:${version}`;

export const groupLineSchema = z.object({
  product_id: z.guid(),
  variant_id: z.guid().nullable(),
  quantity: z.number().int().min(1).max(100),
  /** A box the person filled: its pieces in slot order. */
  box_pieces: z.array(z.guid()).min(1).max(MAX_BOX_SLOTS).optional(),
  gift_wrap: z.literal(true).optional(),
});
export type GroupLine = z.infer<typeof groupLineSchema>;
/** One person's part: what is in their cart. */
export const groupPartSchema = z.array(groupLineSchema).max(50);

/** What a phone in the basket is told about it. */
export interface GroupSummary {
  code: string;
  /** Whose basket it is called. */
  owner: string;
  /** Everybody in it, the longest there first. */
  names: string[];
  pieces: number;
}

/** What somebody goes by in the basket: their first name, else what they wrote. "" when that is no name. */
export function groupName(written: string): string {
  // U+FE0F comes along with an emoji and counts as a mark.
  return (greetingName(written) || written.replace(/[^\p{L}\p{M}\p{N} ]|\ufe0f/gu, " ").replace(/ +/g, " ")).trim().slice(0, 40).trim();
}

const lineId = (line: GroupLine) => `${line.product_id}:${line.variant_id ?? ""}:${cartLineKey(line) ?? ""}`;

/** Everybody's parts as one order: what several of them took is one line. */
export function mergeParts(parts: readonly (readonly GroupLine[])[]): GroupLine[] {
  const merged = new Map<string, GroupLine>();
  for (const line of parts.flat()) {
    const id = lineId(line);
    merged.set(id, { ...line, quantity: line.quantity + (merged.get(id)?.quantity ?? 0) });
  }
  return [...merged.values()];
}

/** What each person gets of an order that may take less than they asked for: whoever joined first is served first. `taken` runs alongside `mergeParts`. */
export function shareOut(parts: readonly (readonly GroupLine[])[], merged: readonly GroupLine[], taken: readonly number[]): { at: number; asked: number; quantity: number }[][] {
  const at = new Map(merged.map((line, i) => [lineId(line), i]));
  const left = [...taken];
  return parts.map((part) =>
    part.map((line) => {
      const i = at.get(lineId(line)) ?? -1;
      const quantity = Math.min(line.quantity, left[i] ?? 0);
      left[i] -= quantity;
      return { at: i, asked: line.quantity, quantity };
    }),
  );
}

/** A short mark of what the order would take: another one as soon as a piece, a quantity or a price changes. */
export function groupMark(merged: readonly GroupLine[], taken: readonly number[], prices: readonly number[]): string {
  return hashToBucket(JSON.stringify(merged.map((line, i) => [lineId(line), taken[i], prices[i]])), 0x7fffffff).toString(36);
}

const WORDS: Record<LocaleCode, { title: (name: string) => string; add: string; one: string; comma: string; share: string }> = {
  ar: {
    title: (name) => `سلة ${name}`,
    add: "ضيف اللي تريده",
    one: "توصيلة وحدة للكل",
    comma: "، ",
    share: "سويت سلة وحدة إلنا كلنا، ضيفوا اللي تريدونه:",
  },
  ku: {
    title: (name) => `سەبەتەی ${name}`,
    add: "چیت دەوێت زیادی بکە",
    one: "یەک گەیاندن بۆ هەمووان",
    comma: "، ",
    share: "سەبەتەیەکم بۆ هەموومان دروست کرد، چیتان دەوێت زیادی بکەن:",
  },
  en: {
    title: (name) => `${name}'s basket`,
    add: "add what you like",
    one: "one delivery for everyone",
    comma: ", ",
    share: "I made one basket for all of us, add what you like:",
  },
};

/** «سلة علي». */
export const groupTitle = (owner: string, locale: LocaleCode) => WORDS[locale].title(owner);

/** What the chat writes under the picture. */
export function groupPreview(owner: string, shop: string, locale: LocaleCode): { title: string; line: string } {
  const { title, add, one, comma } = WORDS[locale];
  return { title: `${title(owner)}: ${add}`, line: `${shop}${comma}${one}` };
}

/** The message somebody sends the others, in their own words; the link stands on a line of its own. */
export const groupMessage = (url: string, locale: LocaleCode) => `${WORDS[locale].share}\n${url}`;
