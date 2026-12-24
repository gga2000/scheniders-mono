import type { I18nString } from "@scheniders/shared";
import { splitList } from "../shell/split-list";
import { matchLine, type ListItem } from "./match-list";

/** One thing a dish needs, and the shop's product for it when it has one. */
export interface Ingredient {
  word: string;
  item: ListItem | null;
}

/** A dish the shop has less than half of says little about this shop. */
const enoughOf = (ingredients: number) => Math.max(2, Math.ceil(ingredients / 2));

/** A dish's ingredients in the page's language, each matched to a product.
 *  Products are named in the shop's language, not the page's, so a word is
 *  looked for in every language the list was written in. */
export function ingredientsOf(list: I18nString, words: string, items: ListItem[]): Ingredient[] {
  const all = [list.ar, list.en, list.ku].map((text) => splitList(text ?? ""));
  return splitList(words).map((word, i) => {
    for (const name of [word, ...all.map((names) => names[i] ?? "")]) {
      const item = name ? matchLine(name, items) : null;
      if (item) return { word, item };
    }
    return { word, item: null };
  });
}

/** What can go in the cart from here: in stock, and sold as it is. */
export const canAdd = (item: ListItem | null): item is ListItem => item !== null && item.left > 0 && !item.byVariant;

/** Whether the shop can really sell most of what makes the dish; on a
 *  product's page, only a dish that uses it. */
export function isCookable(ingredients: Ingredient[], productId: string | null): boolean {
  if (ingredients.filter((i) => canAdd(i.item)).length < enoughOf(ingredients.length)) return false;
  return productId === null || ingredients.some((i) => i.item?.id === productId);
}
