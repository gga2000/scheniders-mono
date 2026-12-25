import type { SectionRenderContext } from "../../../_types";
import { dealScenes, type Scene } from "../shell/scene";
import { stockedCategories, type StockedCategory } from "../shell/stocked-categories";

const photo = (name: string) => `/example-products/looks/t4_daftar/${name}.webp`;

/** The paper worlds: each all of one colour, standing up from a page. */
export const WORLDS: Scene[] = [
  { match: "دفاتر، دفتر، notebooks, دەفتەر", image_url: photo("world-dunes"), tone: "#fecf2f", text: "dark" },
  { match: "أقلام، قلم، ألوان، رسم، pens, pencils, art, قەڵەم، ڕەنگ", image_url: photo("world-forest"), tone: "#fa5a63", text: "dark" },
  { match: "شغل يدوي، شغل إيد، يدويات، تطريز، handmade, crafts, دەستکرد، کاری دەست", image_url: photo("world-marsh"), tone: "#0fbad0", text: "dark" },
  { match: "هدايا، هدية، مناسبات، gifts, دیاری", image_url: photo("world-garden"), tone: "#fa8606", text: "dark" },
  { match: "كتب، كتاب، روايات، رواية، قصص، books, novels, کتێب، ڕۆمان", image_url: photo("city"), tone: "#004cc7", text: "light" },
];

export interface World extends StockedCategory {
  scene: Scene | null;
}

/** The shop's categories, each with a world of its own: the one its name
 *  asks for, else the next one no other category has. */
export function worldsOf(ctx: SectionRenderContext, scenes: Scene[], { most, perPage }: { most: number; perPage: number }): World[] {
  const groups = stockedCategories(ctx).slice(0, most);
  const { own, spare } = dealScenes(groups.map((group) => group.category), scenes);
  let before: Scene | null = null;
  return groups.map((group, i) => {
    // More categories than worlds: they come round again, never twice in a row.
    const again = () => scenes.find((next) => next !== before && next !== own[i + 1]);
    const scene: Scene | null = own[i] ?? spare.shift() ?? again() ?? before;
    before = scene;
    return { ...group, products: group.products.slice(0, perPage), scene };
  });
}
