import { COVER, ground, tiled, type CoverArt } from "../cover-art";
import { LAMPS } from "../looks/led";

const LIT = ["#ff3b24", "#ffb31a", "#2fe06a"];
const STEP = 42;
const EDGE = 27;

/** The lamps that run around the board. */
const chase = (): string => {
  const [across, down] = [Math.round((COVER.width - EDGE * 2) / STEP), Math.round((COVER.height - EDGE * 2) / STEP)];
  const [dx, dy] = [(COVER.width - EDGE * 2) / across, (COVER.height - EDGE * 2) / down];
  const right = COVER.width - EDGE;
  const bottom = COVER.height - EDGE;
  const lamps = [
    ...Array.from({ length: across }, (_, i) => [EDGE + i * dx, EDGE]),
    ...Array.from({ length: down }, (_, i) => [right, EDGE + i * dy]),
    ...Array.from({ length: across }, (_, i) => [right - i * dx, bottom]),
    ...Array.from({ length: down }, (_, i) => [EDGE, bottom - i * dy]),
  ];
  return lamps.map(([x, y], i) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="10.5" fill="${LIT[i % LIT.length]}"/>`).join("");
};

/** «اللوحة الضوئية»: the board alone. The look shows no photos, so neither does this. */
export const LED_COVER: CoverArt = {
  font: { file: "handjet/full.ttf", name: "Handjet700", kurdish: false, scale: 1.7, leading: 0.9 },
  ink: "#ff3b24",
  quiet: "#ffb31a",
  scene: () => ground("#0b0a09") + tiled(LAMPS, "lamps", { left: 0, top: 0, ...COVER }, 1.6) + chase(),
  words: () => ({ left: 90, top: 80, width: 1020, height: 470 }),
};
