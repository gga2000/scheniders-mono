import type { SectionRenderContext } from "../../../_types";
import { namesOf, sceneFor, type Scene } from "../shell/scene";
import { stockedCategories, type StockedCategory } from "../shell/stocked-categories";

/** An aisle's photo; a computer can have its own, with the goods at one side. */
export interface AisleScene extends Scene {
  wide_image_url?: string;
}

export interface Aisle extends StockedCategory {
  scene: AisleScene | null;
}

/** The shop's categories, each with the photo its name asks for. */
export function aislesOf(ctx: SectionRenderContext, scenes: AisleScene[], { most, perAisle }: { most: number; perAisle: number }): Aisle[] {
  return stockedCategories(ctx)
    .slice(0, most)
    .map(({ category, products, ...group }) => ({
      ...group,
      category,
      products: products.slice(0, perAisle),
      scene: category ? sceneFor(namesOf(category), scenes) : null,
    }));
}
