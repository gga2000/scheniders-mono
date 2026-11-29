// =====================================================================
// fit-scale — the "will it fit?" drawing, to scale (Showroom, T5)
// =====================================================================
// The piece stands on a floor line next to a 170 cm person, both drawn at
// one scale taken from the piece's real width and height. Nothing is
// guessed: without a width and a height there is no drawing at all.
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

export interface ShownSize {
  size: PieceSize;
  /** The size option value it belongs to («3 مقاعد»), or null for the product's own. */
  label: string | null;
}

/**
 * The size to draw: the picked size option's own size, else the product's,
 * else the first size option value that has one (named, so the shopper
 * sees which size is drawn). Null when nothing has a width and height.
 */
export function shownSize(product: Product, picks: Record<string, string | null> | undefined): ShownSize | null {
  const sized = (product.options ?? [])
    .filter((o) => o.option_type === "size")
    .flatMap((o) => (o.values_metadata ?? []).map((m) => ({ option: o.name, label: m.label, size: m.size ?? null })))
    .filter((x): x is { option: string; label: string; size: PieceSize } => x.size !== null && x.size.height_cm !== null);
  const picked = sized.find((x) => picks?.[x.option] === x.label);
  if (picked) return { size: picked.size, label: picked.label };
  const own = product.dimensions;
  if (own && own.height_cm !== null) return { size: own, label: null };
  const first = sized[0];
  return first ? { size: first.size, label: first.label } : null;
}
