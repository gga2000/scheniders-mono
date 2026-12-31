// The look's own fixed words: labels that belong to the page's build, not to
// one shop. What a shop says about itself comes from its settings instead.

import type { LocaleCode } from "@scheniders/shared";
import { say } from "../t3/shared";

const WORDS = {
  inShort: ["بالمختصر", "In short"],
  inspiredBy: ["مستوحى من", "Inspired by"],
  onThisPerfume: ["تقييم على هذا العطر", "A review of this perfume"],
  ourScore: ["حسب تجربتنا", "By our own test"],
  nowYouSmellOf: ["ريحتك هسه:", "You smell of:"],
  theirWords: ["كلامهم مو كلامنا", "Their words, not ours"],
  youSave: ["توفّر", "You save"],
  off: ["خصم", "Off"],
  isNew: ["جديد", "New"],
  morning: ["الصبح", "Morning"],
  noon: ["الظهر", "Noon"],
  afternoon: ["العصر", "Afternoon"],
  night: ["الليل", "Night"],
  all: ["الكل", "All"],
  men: ["رجالي", "For men"],
  women: ["نسائي", "For women"],
  unisex: ["للجنسين", "Unisex"],
  upTo: ["خصم لحد", "Up to"],
  swipe: ["اسحب", "Swipe"],
  mostOrdered: ["الأكثر طلباً", "Most ordered"],
  reviewOf: ["تقييم على", "A review of"],
} as const;

export type WordKey = keyof typeof WORDS;

/** One of the look's words in the shopper's language; Kurdish reads the Arabic. */
export const word = (key: WordKey, locale: LocaleCode): string => say(locale, WORDS[key][0], WORDS[key][1]);

/** The part of the day an hour belongs to, as the day chapter names it. */
export function partOfDay(hour: number): WordKey {
  return hour < 12 ? "morning" : hour < 16 ? "noon" : hour < 19 ? "afternoon" : "night";
}

/** A number written in groups («0777 970 3832») reads as one word: inside
 *  Arabic text its groups keep their order, and no line breaks between them. */
export const wholeNumbers = (text: string): string => text.replace(/(\d) (?=\d)/g, "$1\u00a0");

/** A clock as shoppers here read it: twelve hours, no leading zero. */
export const clockText = (minutes: number): string => `${Math.floor(minutes / 60) % 12 || 12}:${String(minutes % 60).padStart(2, "0")}`;
