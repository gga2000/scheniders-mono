import { matchesAllTokens, searchTokens } from "@scheniders/shared";
import type { Category } from "../../../types";
import { categoryName } from "./category-name";
import { splitList } from "./split-list";

/** A photo and its colour, for the categories its words name. */
export interface Scene {
  match: string;
  image_url: string;
  tone: string;
  text: "light" | "dark";
}

/** The scene whose words are in the category's name, in any language. */
export function sceneFor<S extends Scene>(names: string[], scenes: S[]): S | null {
  const name = names.join(" ");
  return scenes.find((scene) => splitList(scene.match).some((word) => matchesAllTokens(name, searchTokens(word)))) ?? null;
}

/** Every name a category has, for `sceneFor`. */
export const namesOf = (category: Category): string[] =>
  (["ar", "en", "ku"] as const).map((locale) => categoryName(category, locale));
