// =====================================================================
// fit-scale — the "will it fit?" drawing, to scale (Showroom, T5)
// =====================================================================
// The piece stands on a floor line next to a 170 cm person, both drawn at
// one scale taken from the piece's real width and height. Nothing is
// guessed: without a width and a height there is no drawing at all.
// `placeFit` then stands the two in the frame so their labels never
// collide, whatever the piece's shape.
// =====================================================================

import type { PieceSize } from "@scheniders/shared";
import type { Product } from "../types";

/** The person the piece is measured against. */
export const PERSON_CM = 170;
/** The person outline's width over its height (the drawing's 54 × 216 box). */
export const PERSON_ASPECT = 54 / 216;

export interface FitLayout {
  /** Pixels per cm. */
  scale: number;
  pieceWidth: number;
  pieceHeight: number;
  personWidth: number;
  personHeight: number;
}

/**
 * Lay the piece and the person out in a box `width` × `height` px with
 * `gap` px between them, at the largest scale that fits both. Null when the
 * piece has no height or the box has no room.
 */
export function fitLayout(size: PieceSize | null, box: { width: number; height: number; gap: number }): FitLayout | null {
  if (!size || size.height_cm === null) return null;
  const across = size.width_cm + PERSON_CM * PERSON_ASPECT;
  const tall = Math.max(size.height_cm, PERSON_CM);
  const room = box.width - box.gap;
  if (room <= 0 || box.height <= 0) return null;
  const scale = Math.min(room / across, box.height / tall);
  const px = (cm: number) => Math.round(cm * scale * 10) / 10;
  return {
    scale,
    pieceWidth: px(size.width_cm),
    pieceHeight: px(size.height_cm),
    personWidth: px(PERSON_CM * PERSON_ASPECT),
    personHeight: px(PERSON_CM),
  };
}

/** Room either side of the drawing, px. */
const SIDE = 20;
/** The least room between the person and the piece, px. */
const MIN_GAP = 26;
/** The height line beside the piece: this far off it, this wide, px. */
export const FIT_LINE_OFF = 8;
export const FIT_LINE_WIDTH = 12;
/** The least room between a label and the person or the other label, px. */
const CLEAR = 8;
/** The least room between a label and the frame's edge, px. */
export const FIT_LABEL_EDGE = 6;

export interface FitPlacement extends FitLayout {
  /** Offsets from the frame's reading-start edge (left in English, right
   *  in Arabic), px: the person's near side, the piece's near side, and
   *  the middle of the height line on the piece's far side. */
  personStart: number;
  pieceStart: number;
  heightLineAt: number;
}

/**
 * Where a label `width` px wide, centred on `at`, starts once kept
 * FIT_LABEL_EDGE inside a frame `frame` px wide (the drawing's labels are
 * placed this way in CSS, with `clamp()`).
 */
export function labelStart(at: number, width: number, frame: number): number {
  return Math.max(FIT_LABEL_EDGE, Math.min(at - width / 2, frame - FIT_LABEL_EDGE - width));
}

/**
 * The drawing placed in a frame `width` px wide with `height` px for the
 * person and the piece: both stand centred, the person on the reading
 * side. The person's label sits centred over the head and the height
 * label centred on the height line, each kept inside the frame; a narrow
 * piece stands further from the person so that neither label touches the
 * person or the other label. `labels` are the two labels' measured widths.
 */
export function placeFit(
  size: PieceSize | null,
  frame: { width: number; height: number },
  labels: { person: number; height: number },
): FitPlacement | null {
  const line = FIT_LINE_OFF + FIT_LINE_WIDTH;
  let gap = MIN_GAP;
  let placed: FitPlacement | null = null;
  // A wider gap can shrink a drawing that fills the width, and a clamped
  // label moves only half as far: a few rounds settle it.
  for (let round = 0; round < 6; round++) {
    const layout = fitLayout(size, { width: frame.width - SIDE * 2 - line, height: frame.height, gap });
    if (!layout) return placed;
    const personStart = (frame.width - (layout.personWidth + gap + layout.pieceWidth)) / 2;
    const pieceStart = personStart + layout.personWidth + gap;
    const heightLineAt = pieceStart + layout.pieceWidth + FIT_LINE_OFF + FIT_LINE_WIDTH / 2;
    placed = { ...layout, personStart, pieceStart, heightLineAt };
    const personReach = Math.max(
      personStart + layout.personWidth,
      labelStart(personStart + layout.personWidth / 2, labels.person, frame.width) + labels.person,
    );
    const short = personReach + CLEAR - labelStart(heightLineAt, labels.height, frame.width);
    if (short <= 0.5) break;
    gap += short;
  }
  return placed;
}

/** What a drawing needs of a product. */
export type SizedProduct = Pick<Product, "options" | "dimensions">;

/** A piece whose front can be drawn: it has a width and a height. */
export type DrawnSize = PieceSize & { height_cm: number };
const drawable = (size: PieceSize | null | undefined): size is DrawnSize => !!size && size.height_cm !== null;

/** The size option's values that carry a size of their own. */
const optionSizes = (product: SizedProduct) =>
  (product.options ?? [])
    .filter((o) => o.option_type === "size")
    .flatMap((o) => (o.values_metadata ?? []).flatMap((m) => (drawable(m.size) ? [{ option: o.name, label: m.label, size: m.size }] : [])));

/** Every size the product can be drawn at: its own, and its size option's. */
export const drawnSizes = (product: SizedProduct): DrawnSize[] => [
  ...(drawable(product.dimensions) ? [product.dimensions] : []),
  ...optionSizes(product).map((x) => x.size),
];

export interface ShownSize {
  size: DrawnSize;
  /** The size option value it belongs to («3 مقاعد»), or null for the product's own. */
  label: string | null;
}

/**
 * The size to draw: the picked size option's own size, else the product's,
 * else the first size option value that has one (named, so the shopper
 * sees which size is drawn). Null when nothing has a width and height.
 */
export function shownSize(product: SizedProduct, picks: Record<string, string | null> | undefined): ShownSize | null {
  const sized = optionSizes(product);
  const picked = sized.find((x) => picks?.[x.option] === x.label);
  if (picked) return { size: picked.size, label: picked.label };
  if (drawable(product.dimensions)) return { size: product.dimensions, label: null };
  const first = sized[0];
  return first ? { size: first.size, label: first.label } : null;
}
