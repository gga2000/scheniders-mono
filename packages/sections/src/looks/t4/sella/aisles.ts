import type { SectionRenderContext } from "../../../_types";
import { dealScenes, type Scene } from "../shell/scene";
import { stockedCategories, type StockedCategory } from "../shell/stocked-categories";

/** An aisle's photo; a computer can have its own, with the goods at one side. */
export interface AisleScene extends Scene {
  wide_image_url?: string;
}

export interface Aisle extends StockedCategory {
  scene: AisleScene | null;
  /** The colour of its walls: its photo's, or one no photo here stands on.
   *  Null once those run out, and then the look's own colours take turns. */
  wall: Pick<Scene, "tone" | "text"> | null;
}

/** The shop's categories, each with the photo its name asks for. Two that
 *  ask for the same one don't share it: the second is a plain wall. */
export function aislesOf(ctx: SectionRenderContext, scenes: AisleScene[], { most, perAisle }: { most: number; perAisle: number }): Aisle[] {
  const groups = stockedCategories(ctx).slice(0, most);
  const { own, spare } = dealScenes(groups.map((group) => group.category), scenes);
  return groups.map((group, i) => {
    const scene = own[i] ?? null;
    return { ...group, products: group.products.slice(0, perAisle), scene, wall: scene ?? spare.shift() ?? null };
  });
}
