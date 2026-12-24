import { matchesAllTokens, searchTokens } from "@scheniders/shared";
import type { SectionRenderContext } from "../../../_types";
import { categoryName } from "../shell/category-name";
import { stockedCategories, type StockedCategory } from "../shell/stocked-categories";
import { splitList } from "./match-list";

/** A photo and its colour, for the categories its words name. */
export interface Scene {
  match: string;
  image_url: string;
  wide_image_url?: string;
  tone: string;
  text: "light" | "dark";
}

export interface Aisle extends StockedCategory {
  scene: Scene | null;
}

/** The scene whose words are in the category's name, in any language. */
export function sceneFor(names: string[], scenes: Scene[]): Scene | null {
  const name = names.join(" ");
  return scenes.find((scene) => splitList(scene.match).some((word) => matchesAllTokens(name, searchTokens(word)))) ?? null;
}

/** Every name a category has, for `sceneFor`. */
export const namesOf = (category: Parameters<typeof categoryName>[0]): string[] =>
  (["ar", "en", "ku"] as const).map((locale) => categoryName(category, locale));

/** The shop's categories, each with the photo its name asks for. */
export function aislesOf(ctx: SectionRenderContext, scenes: Scene[], { most, perAisle }: { most: number; perAisle: number }): Aisle[] {
  return stockedCategories(ctx)
    .slice(0, most)
    .map(({ category, products, ...group }) => ({
      ...group,
      category,
      products: products.slice(0, perAisle),
      scene: category ? sceneFor(namesOf(category), scenes) : null,
    }));
}
