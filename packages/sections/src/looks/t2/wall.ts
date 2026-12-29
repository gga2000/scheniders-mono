// The product walls of the t2 looks. Which tile is large follows the PLACE it
// stands in, never the product in it, so a wall keeps its shape when a shopper
// sorts or filters, and its last row ends flush whatever the number.
//
// All of it is plain CSS on the grid's own children (its "show more" tile
// too): `wallCss` writes the rules, and `_tech-walls.test.tsx` lays 1 to 40
// tiles out the way a browser does to prove that no number leaves a hole.

/** `lying`: two columns. `big`: two columns and two rows. `band`: the whole
 *  row of a computer. Every other tile is a small one. */
export type Shape = "lying" | "big" | "band";

export interface Place {
  shape: Shape;
  /** Its place in a group of tiles, counted from one. */
  at: number;
  /** Only with this many tiles left, itself included: at least, at most. */
  left?: readonly [least: number, most?: number];
  /** In every second group it stands on the other side. */
  turns?: boolean;
}

export interface Rhythm {
  /** The pattern starts again after so many tiles. */
  group: number;
  phone: readonly Place[];
  computer: readonly Place[];
}

/** `left` for the tile that ends the wall. */
export const LAST = [1, 1] as const;

const leftOf = ([least, most]: readonly [number, number?] = [1]): string =>
  `${least > 1 ? `:nth-last-child(n+${least})` : ""}${most ? `:nth-last-child(-n+${most})` : ""}`;

/** How a look draws a shape, `&` standing for the tile. */
type Drawing = Partial<Record<Shape, string>>;

const SPAN: Record<Shape, string> = {
  lying: "grid-column:span 2",
  big: "grid-column:span 2;grid-row:span 2",
  band: "grid-column:1/-1",
};

function screenCss(wall: string, group: number, places: readonly Place[], draw: Drawing): string {
  const shapes = [...new Set(places.map((p) => p.shape))];
  return shapes
    .map((shape) => {
      const here = places.filter((p) => p.shape === shape).map((p) => `:nth-child(${group}n+${p.at})${leftOf(p.left)}`);
      return `${wall}>:is(${here.join()}){${SPAN[shape]}}${(draw[shape] ?? "").replaceAll("&", `${wall}>article:is(${here.join()})`)}`;
    })
    .concat(places.filter((p) => p.turns).map((p) => `${wall}>:nth-child(${group * 2}n+${group + p.at})${leftOf(p.left)}{grid-column:3/span 2}`))
    .join("\n");
}

/** What a photo's `sizes` says: a browser that can (`auto`) measures the tile
 *  itself, wherever sorting puts it; the others go by its first place. */
export const wallSizes = (firstPlace: string): string => `auto, ${firstPlace}`;

/** Under and over a computer's 64rem, the way Tailwind's `lg:` splits them. */
export const ON_PHONE = "@media (max-width:1023.98px)";
export const ON_COMPUTER = "@media (min-width:1024px)";

export const wallCss = (wall: string, { group, phone, computer }: Rhythm, draw: { phone: Drawing; computer: Drawing }): string => `
${ON_PHONE}{
${screenCss(wall, group, phone, draw.phone)}
}
${ON_COMPUTER}{
${screenCss(wall, group, computer, draw.computer)}
}
`;

/** A wall of equal tiles, four across on a computer: a last row that is not
 *  full stands in the middle, and one, two or three products take the room of
 *  a full row. The grid has 24 columns there. */
export const evenWallCss = (wall: string): string => `
${ON_COMPUTER}{
${wall}>*{grid-column:span 6}
${wall}>:nth-child(4n+1):nth-last-child(3){grid-column:4/span 6}
${wall}>:nth-child(4n+1):nth-last-child(2){grid-column:7/span 6}
${wall}>:nth-child(4n+1):last-child{grid-column:10/span 6}
${wall}>:first-child:nth-last-child(3),${wall}>:first-child:nth-last-child(3)~*{grid-column:span 8}
${wall}>:first-child:nth-last-child(2){grid-column:5/span 8}
${wall}>:first-child:nth-last-child(2)~*{grid-column:span 8}
${wall}>:first-child:last-child{grid-column:8/span 10}
}
`;

interface MoreTile {
  ground: string;
  ink: string;
  number: string;
  pill: string;
  pillInk: string;
  corner: string;
  pillCorner: string;
}

/** The tile that opens the rest of a long list (catalog-grid.tsx), in the
 *  look's own paint: how many are left, large, and the way to them. It brings
 *  its colours as inline styles, hence the `!important`. */
export const moreTileCss = (wall: string, t: MoreTile): string => `
${wall}>[data-load-more]{gap:.5rem;padding:2rem 1rem;background:${t.ground}!important;color:${t.ink};border-radius:${t.corner}!important;box-shadow:none!important}
${wall}>[data-load-more]>span{color:inherit!important;font-size:15px}
${wall}>[data-load-more]>[data-remaining]{color:${t.number}!important;font-size:clamp(46px,6vw,88px)}
${wall}>[data-load-more]>[data-remaining]+span{display:none}
${wall}>[data-load-more]>span:last-child{height:48px;padding:0 1.5em;background:${t.pill}!important;color:${t.pillInk}!important;border-radius:${t.pillCorner}!important;font-size:16px}
`;
