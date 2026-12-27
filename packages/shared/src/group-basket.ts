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
//
// The names and words here travel to the phone; how parts are read and added
// up is the server's (group-parts.ts).
// =====================================================================

import { greetingName } from "./greeting-name";
import type { LocaleCode } from "./types/store-config-v2";

/** How long a basket stays from the last change to it. */
export const GROUP_BASKET_DAYS = 3;
/** The database holds it to this too. */
export const GROUP_BASKET_PEOPLE = 12;

/** The page's path under the store's address. */
export const groupBasketPath = (code: string) => `/g/${code}`;
/** The link preview's picture; its address changes with the basket, because WhatsApp and the CDN keep what they fetched. */
export const groupPicturePath = (code: string, mark: string) => `/share-picture/group/${code}/${mark}`;

/** One line of somebody's part: what is in their cart, without a price. */
export type GroupLine = {
  product_id: string;
  variant_id: string | null;
  quantity: number;
  /** A box the person filled: its pieces in slot order. */
  box_pieces?: string[];
  gift_wrap?: true;
};

/** What a phone in the basket is told about it. */
export interface GroupSummary {
  code: string;
  /** Whose basket it is called. */
  owner: string;
  /** Everybody in it, the longest there first. */
  names: string[];
  pieces: number;
  /** One more with every change to it: of two summaries, the later has the higher number. */
  version: number;
}

/** Where a basket stands: it takes pieces, somebody ordered it, or its time is over. */
export type GroupState = "open" | "ordered" | "ended";

/** What somebody goes by in the basket: their first name, else what they wrote. "" when that is no name. */
export function groupName(written: string): string {
  // U+FE0F comes along with an emoji and counts as a mark.
  return (greetingName(written) || written.replace(/[^\p{L}\p{M}\p{N} ]|\ufe0f/gu, " ").replace(/ +/g, " ")).trim().slice(0, 40).trim();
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
