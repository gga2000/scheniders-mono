import type { PriceListLook } from "@scheniders/shared";
import { LATTICE } from "./lattice";

// The picture a chat shows under the list's link, in the list's own look:
// some of its products and the shop's name. The store draws it as a file
// (apps/storefront/lib/price-list-cover-render.ts), so it is an SVG without
// words; the words are lettered over it.

/** 1.91:1, the shape Facebook and WhatsApp show whole. */
export const COVER = { width: 1200, height: 630 } as const;
/** As many products as a cover has room for. */
export const COVER_PHOTOS = 3;

export interface CoverBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface CoverArt {
  /** A folder in ./fonts whose full.ttf holds Arabic and Latin letters, and the face's name inside it. */
  font: { folder: string; name: string };
  /** The shop's name, and the line under it. */
  ink: string;
  quiet: string;
  /** Everything but the words. A photo is an address an SVG image can hold. */
  scene: (photos: readonly string[]) => string;
  /** The words' room beside so many photos. */
  words: (photos: number) => CoverBox;
}

const WHOLE: CoverBox = { left: 120, top: 90, width: 960, height: 450 };

/** A photo that fills `shape`, cut by it. */
const photoIn = (href: string, id: string, { left, top, width, height }: CoverBox, shape: string): string =>
  `<clipPath id="${id}">${shape}</clipPath><image href="${href}" x="${left}" y="${top}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id})"/>`;

const ground = (colour: string): string => `<rect width="${COVER.width}" height="${COVER.height}" fill="${colour}"/>`;

/** An arched window as wide as `width`, its corners at the foot rounded by `foot`. */
const arch = ({ left, top, width, height }: CoverBox, foot: number): string => {
  const [right, bottom, round] = [left + width, top + height, width / 2];
  return `M${left} ${bottom - foot}V${top + round}A${round} ${round} 0 0 1 ${right} ${top + round}V${bottom - foot}Q${right} ${bottom} ${right - foot} ${bottom}H${left + foot}Q${left} ${bottom} ${left} ${bottom - foot}Z`;
};

const inside = (box: CoverBox, by: number): CoverBox => ({ left: box.left + by, top: box.top + by, width: box.width - by * 2, height: box.height - by * 2 });

const SHANASHEEL_WINDOWS: Record<number, CoverBox> = {
  1: { left: 118, top: 66, width: 372, height: 498 },
  2: { left: 62, top: 82, width: 282, height: 466 },
  3: { left: 48, top: 104, width: 214, height: 422 },
};

export const COVER_ART: Record<PriceListLook, CoverArt> = {
  shanasheel: {
    font: { folder: "rakkas", name: "Rakkas" },
    ink: "#ffd29a",
    quiet: "#f6e3c5",
    scene: (photos) => {
      const window = SHANASHEEL_WINDOWS[photos.length];
      return (
        `<defs><pattern id="lattice" width="66" height="66" patternUnits="userSpaceOnUse">${LATTICE}</pattern></defs>${ground("#611c2b")}${ground("url(#lattice)")}` +
        photos
          .map((href, i) => {
            const box = { ...window, left: window.left + i * (window.width + 26) };
            return `<path d="${arch(box, 14)}" fill="#611c2b" stroke="#ffd29a" stroke-width="5"/>${photoIn(href, `p${i}`, inside(box, 12), `<path d="${arch(inside(box, 12), 6)}"/>`)}`;
          })
          .join("")
      );
    },
    words: (photos) => (photos === 0 ? WHOLE : photos === 1 ? { left: 560, top: 90, width: 570, height: 450 } : photos === 2 ? { left: 700, top: 90, width: 446, height: 450 } : { left: 772, top: 90, width: 382, height: 450 }),
  },
  menu: {
    font: { folder: "ruqaa", name: "Aref Ruqaa Bold" },
    ink: "#6a2a35",
    quiet: "#7a5c4d",
    scene: (photos) => {
      const rooms: CoverBox[] =
        photos.length < 3
          ? photos.map((_, i) => ({ left: 0, top: i * 318, width: 500, height: photos.length === 1 ? COVER.height : 312 }))
          : [{ left: 0, top: 0, width: 344, height: COVER.height }, ...[0, 318].map((top) => ({ left: 350, top, width: 220, height: 312 }))];
      const strip = photos.length === 0 ? 0 : photos.length < 3 ? 500 : 570;
      const edge = { left: strip + 26, top: 26, width: COVER.width - strip - 52, height: COVER.height - 52 };
      return (
        `${ground("#f7f0e3")}<rect width="${strip}" height="${COVER.height}" fill="#1f120d"/>` +
        photos.map((href, i) => photoIn(href, `p${i}`, rooms[i], `<rect x="${rooms[i].left}" y="${rooms[i].top}" width="${rooms[i].width}" height="${rooms[i].height}"/>`)).join("") +
        `<rect x="${edge.left}" y="${edge.top}" width="${edge.width}" height="${edge.height}" fill="none" stroke="#cdb79c" stroke-width="3"/>`
      );
    },
    words: (photos) => (photos === 0 ? WHOLE : photos < 3 ? { left: 570, top: 80, width: 560, height: 470 } : { left: 636, top: 80, width: 498, height: 470 }),
  },
  poster: {
    font: { folder: "baloo", name: "Baloo Bhaijaan 2 ExtraBold" },
    ink: "#1d1715",
    quiet: "#d91f36",
    scene: (photos) => {
      const tiles: Array<CoverBox & { fill: string; round: CoverBox }> =
        photos.length === 1
          ? [{ left: 24, top: 24, width: 580, height: 582, fill: "#d91f36", round: { left: 92, top: 74, width: 560, height: 560 } }]
          : [
              { left: 24, top: 24, width: 372, height: 582, fill: "#d91f36", round: { left: 60, top: 150, width: 440, height: 440 } },
              { left: 412, top: 24, width: 290, height: photos.length === 2 ? 582 : 283, fill: "#1d1715", round: photos.length === 2 ? { left: 436, top: 210, width: 360, height: 360 } : { left: 476, top: 50, width: 270, height: 270 } },
              { left: 412, top: 323, width: 290, height: 283, fill: "#ffd29a", round: { left: 476, top: 349, width: 270, height: 270 } },
            ];
      return (
        ground("#f5efe4") +
        photos
          .map((href, i) => {
            const { fill, round, ...tile } = tiles[i];
            const shape = `<rect x="${tile.left}" y="${tile.top}" width="${tile.width}" height="${tile.height}" rx="38"/>`;
            const [cx, cy, r] = [round.left + round.width / 2, round.top + round.height / 2, round.width / 2];
            return `<clipPath id="t${i}">${shape}</clipPath><g clip-path="url(#t${i})"><rect x="${tile.left}" y="${tile.top}" width="${tile.width}" height="${tile.height}" fill="${fill}"/>${photoIn(href, `p${i}`, round, `<circle cx="${cx}" cy="${cy}" r="${r}"/>`)}</g>`;
          })
          .join("")
      );
    },
    words: (photos) => (photos === 0 ? WHOLE : photos === 1 ? { left: 650, top: 80, width: 500, height: 470 } : { left: 742, top: 80, width: 418, height: 470 }),
  },
};
