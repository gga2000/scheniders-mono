import type { SectionRenderContext } from "../../../_types";
import { namesOf, sceneFor, type Scene } from "../shell/scene";
import { stockedCategories, type StockedCategory } from "../shell/stocked-categories";

const photo = (name: string) => `/example-products/looks/t4_daftar/world-${name}.webp`;

/** The paper worlds: each all of one colour, standing up from a page. */
export const WORLDS: Scene[] = [
  { match: "دفاتر، دفتر، كتب، روايات، notebooks, books, دەفتەر، کتێب", image_url: photo("dunes"), tone: "#fecf2f", text: "dark" },
  { match: "أقلام، قلم، ألوان، رسم، pens, pencils, art, قەڵەم، ڕەنگ", image_url: photo("forest"), tone: "#fa5a63", text: "dark" },
  { match: "شغل يدوي، شغل إيد، يدويات، تطريز، handmade, crafts, دەستکرد، کاری دەست", image_url: photo("marsh"), tone: "#0fbad0", text: "dark" },
  { match: "هدايا، هدية، مناسبات، gifts, دیاری", image_url: photo("garden"), tone: "#fa8606", text: "dark" },
];

export interface World extends StockedCategory {
  scene: Scene | null;
}

/** The shop's categories, each with a world of its own: the one its name
 *  asks for, else the next one no other category has. */
export function worldsOf(ctx: SectionRenderContext, scenes: Scene[], { most, perPage }: { most: number; perPage: number }): World[] {
  const groups = stockedCategories(ctx).slice(0, most);
  const named = groups.map(({ category }) => (category ? sceneFor(namesOf(category), scenes) : null));
  const taken = new Set<Scene>();
  const own = named.map((scene) => {
    if (!scene || taken.has(scene)) return null;
    taken.add(scene);
    return scene;
  });
  const spare = scenes.filter((scene) => !taken.has(scene));
  return groups.map((group, i) => ({
    ...group,
    products: group.products.slice(0, perPage),
    scene: own[i] ?? spare.shift() ?? named[i] ?? scenes[i % scenes.length] ?? null,
  }));
}
