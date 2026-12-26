import { COVER, drawn, photoInCircle, tiled, type CoverArt, type CoverBox } from "../cover-art";
import { CARD, CLOTH, FORK, KNIFE, RED } from "../looks/sufra";

/** The plates: how large, and their middles. */
const PLATES: Record<number, { size: number; at: Array<[x: number, y: number]> }> = {
  1: { size: 430, at: [[310, 315]] },
  2: { size: 268, at: [[196, 176], [430, 454]] },
  3: { size: 250, at: [[178, 164], [528, 164], [353, 462]] },
};

/** Where the runner that holds the name begins, beside so many plates. */
const RUNNER: Record<number, number> = { 0: 0, 1: 630, 2: 690, 3: 742 };
const SCALLOP = 63;

/** Red cloth from `left` to the edge, scalloped where it ends. */
const runner = (left: number): string =>
  `<path fill="${RED}" d="M${COVER.width} 0H${left}${Array.from({ length: COVER.height / SCALLOP }, () => `a30 31.5 0 0 0 0 ${SCALLOP}`).join("")}H${COVER.width}Z"/>`;

/** «السفرة»: products served on a checked cloth, the name on its red runner. */
export const SUFRA_COVER: CoverArt = {
  font: { file: "lalezar/full.ttf", name: "Lalezar", kurdish: false },
  ink: CARD,
  quiet: "#ffd9a0",
  scene: (photos) =>
    tiled(CLOTH, "cloth", { left: 0, top: 0, ...COVER }, 1.875) +
    (photos.length === 0 ? `<rect x="110" y="80" width="980" height="470" rx="60" fill="${RED}"/><rect x="128" y="98" width="944" height="434" rx="46" fill="none" stroke="${CARD}" stroke-width="4"/>` : runner(RUNNER[photos.length])) +
    photos
      .map((href, i) => {
        const { size, at } = PLATES[photos.length];
        const [x, y] = at[i];
        const beside = (left: number) => ({ left, top: y - size * 0.35, width: size * 0.12, height: size * 0.72 });
        return (
          drawn(FORK, beside(x - size * 0.655)) +
          drawn(KNIFE, beside(x + size * 0.535)) +
          `<circle cx="${x}" cy="${y + 6}" r="${size / 2}" fill="#b8957a"/><circle cx="${x}" cy="${y}" r="${size / 2}" fill="#fffdf8"/><circle cx="${x}" cy="${y}" r="${size * 0.425}" fill="none" stroke="#ead9bd" stroke-width="4"/>` +
          photoInCircle(href, `p${i}`, x, y, size * 0.78)
        );
      })
      .join(""),
  words: (photos): CoverBox => (photos === 0 ? { left: 170, top: 110, width: 860, height: 410 } : { left: RUNNER[photos] + 20, top: 80, width: COVER.width - RUNNER[photos] - 60, height: 470 }),
};
