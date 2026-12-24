export interface Cloth {
  image: string;
  /** What the title is stamped in: gold on dark cloth, ink on pale cloth. */
  foil: "gold" | "ink";
}

const cloth = (name: string, foil: Cloth["foil"]): Cloth => ({ image: `/example-products/looks/t4_daftar/spine-${name}.webp`, foil });

/** The cloth each book of the pile is bound in, from the top down. */
export const CLOTHS = [
  cloth("marigold", "ink"),
  cloth("navy", "gold"),
  cloth("red", "gold"),
  cloth("cream", "ink"),
  cloth("rust", "gold"),
  cloth("lilac", "ink"),
] as const satisfies readonly Cloth[];

/** The book at the bottom, which holds everything the shop sells. */
export const LAST_CLOTH: Cloth = cloth("burgundy", "gold");
