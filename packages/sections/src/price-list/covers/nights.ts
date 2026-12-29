import { COVER, drawn, ground, photoIn, tiled, type CoverArt, type CoverBox } from "../cover-art";
import { CAP, FOOT, LIGHT, MOON, NIGHT, RIVER, SKYLINE, STARS } from "../looks/nights";
import type { Drawing } from "../svg";

/** The lanterns: how wide, how high their glass is, and the middle of each. */
const LANTERNS: Record<number, { width: number; glass: number; at: number[] }> = {
  1: { width: 306, glass: 300, at: [330] },
  2: { width: 238, glass: 262, at: [206, 500] },
  3: { width: 190, glass: 214, at: [138, 360, 582] },
};
/** The rope from the left edge to where it leaves at the top, and the point that pulls it down. */
const ROPE = { from: 14, pull: 132, to: -20, end: 800 };
const ropeAt = (x: number): number => {
  const way = x / ROPE.end;
  return (1 - way) ** 2 * ROPE.from + 2 * way * (1 - way) * ROPE.pull + way ** 2 * ROPE.to;
};
/** The city's lights on the water. */
const SHIMMER: Drawing = [300, 74, `<path d="M24 16h54M140 24h30M214 12h44M70 38h72M196 42h60M10 56h36M118 60h60" stroke="#4157b4" stroke-width="4" stroke-linecap="round"/>`];
const GROUND = 556;

const lantern = (href: string, id: string, x: number, width: number, glass: number): string => {
  const cap = width / 3;
  const top = ropeAt(x) + 24;
  const box = { left: x - width / 2 + 6, top: top + cap, width: width - 12, height: glass };
  const shape = (by: number) => `<rect x="${box.left + by}" y="${box.top + by}" width="${box.width - by * 2}" height="${box.height - by * 2}" rx="${glass * 0.2 - by}" ry="${glass * 0.42 - by}"/>`;
  return (
    ground(LIGHT, { left: x - 2, top: ropeAt(x), width: 4, height: 28 }) +
    drawn(CAP, { left: x - width / 2, top, width, height: cap }) +
    drawn(FOOT, { left: x - width / 2, top: top + cap + glass, width, height: cap }) +
    `<g fill="${LIGHT}">${shape(0)}</g>${photoIn(href, id, box, shape(7))}`
  );
};

/** «ليالي بغداد»: products as lanterns over the lit city. */
export const NIGHTS_COVER: CoverArt = {
  font: { file: "ruqaa/full.ttf", name: "Aref Ruqaa Bold", kurdish: true },
  ink: LIGHT,
  quiet: "#fff8e4",
  scene: (photos) => {
    const { width, glass, at } = LANTERNS[photos.length] ?? { width: 0, glass: 0, at: [] };
    const river = { left: 0, top: GROUND, width: COVER.width, height: COVER.height - GROUND };
    return (
      ground(NIGHT) +
      tiled(STARS, "stars", { left: 0, top: 0, width: COVER.width, height: 110 }, 1.15) +
      drawn(MOON, { left: 1064, top: 30, width: 92, height: 92 }) +
      [0, 600].map((left) => drawn(SKYLINE, { left, top: GROUND - 169, width: 600, height: 170 })).join("") +
      ground(RIVER, river) +
      tiled(SHIMMER, "shimmer", river) +
      `<path d="M0 ${ROPE.from}Q${ROPE.end / 2} ${ROPE.pull} ${ROPE.end} ${ROPE.to}" fill="none" stroke="${LIGHT}" stroke-width="4"/>` +
      photos.map((href, i) => lantern(href, `p${i}`, at[i], width, glass)).join("")
    );
  },
  words: (photos) => (photos === 0 ? { left: 120, top: 90, width: 960, height: 300 } : photos === 1 ? { left: 560, top: 110, width: 570, height: 300 } : { left: 712, top: 110, width: 440, height: 300 }),
};
