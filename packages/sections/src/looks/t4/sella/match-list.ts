import { matchesAllTokens, searchTokens } from "@scheniders/shared";
import type { ProductTile } from "../shell/product-tile";

/** A product the list can match: its tile and the words it is found by. */
export interface ListItem extends ProductTile {
  words: string;
}

/** The lines of what a shopper typed or pasted: one thing each. */
export function splitList(text: string): string[] {
  return text
    .split(/[\n,،؛;]+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/** Amounts and joining words people write beside a thing's name
 *  («2 طماطة», «كيلو خيار»): they are not part of what is searched. */
const AMOUNT = /^(?:[\d٠-٩.]+|كيلو|نص|ربع|كغم|غم|لتر|علبة|حبة|و|kg|g|kilo|a|an|some|of)$/iu;

/** One thing, the different names it goes by at the market and on a shelf. */
const SAME_THING = [
  ["رز", "تمن", "أرز", "rice"],
  ["خبز", "صمون", "bread"],
  ["لبن", "روبة", "زبادي", "yoghurt", "yogurt"],
  ["بطاطا", "بتيتة", "بطاطس", "potato"],
  ["شكر", "سكر", "sugar"],
  ["زيت", "دهن", "oil"],
  ["جاي", "شاي", "چاي", "tea"],
  ["طماطة", "طماطم", "بندورة", "tomato"],
  ["خضرة", "خضروات", "كرفس", "معدنوس", "herbs"],
  ["عدس", "lentils"],
  ["خيار", "cucumbers", "cucumber"],
  ["بيض", "بيضة", "egg", "eggs"],
].map((names) => names.flatMap((name) => searchTokens(name)));

const namesOf = (token: string): string[] => SAME_THING.find((names) => names.includes(token)) ?? [token];

/** The first product that has every word of the line in it, under
 *  any of the word's names; the word as written wins, then one that can
 *  be ordered wins over one that is out. */
export function matchLine(line: string, items: ListItem[]): ListItem | null {
  const tokens = searchTokens(line).filter((t) => !AMOUNT.test(t));
  if (tokens.length === 0) return null;
  const exact = items.filter((item) => matchesAllTokens(item.words, tokens));
  const hits =
    exact.length > 0
      ? exact
      : items.filter((item) => tokens.every((t) => namesOf(t).some((name) => matchesAllTokens(item.words, [name]))));
  return hits.find((item) => item.left > 0) ?? hits[0] ?? null;
}

/** How many of it the line asks for: a leading or trailing whole number. */
export function amountIn(line: string): number {
  const western = line.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  const found = /(?:^|\s)(\d{1,2})(?:\s|$)/.exec(western);
  return found ? Math.max(1, Number(found[1])) : 1;
}
