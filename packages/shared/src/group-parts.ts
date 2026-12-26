// =====================================================================
// A shared basket on the server: reading the parts, adding them up
// =====================================================================
// Each phone sends its own cart (group-basket.ts); the order is all of them
// together.
// =====================================================================

import { z } from "zod";
import { cartLineKey, MAX_BOX_SLOTS } from "./box-fill";
import type { GroupLine } from "./group-basket";
import { hashToBucket } from "./types/store-config-v2-resolver";

/** The key of the order a person makes of a basket as it stood at `version`: once the basket was ordered or changed, the database stops the order. */
export const groupOrderKey = (basketId: string, personId: string, version: number) => `group:${basketId}:${personId}:${version}`;

/** One person's part, as their phone sends it and as it is kept. */
export const groupPartSchema = z
  .array(
    z.object({
      product_id: z.guid(),
      variant_id: z.guid().nullable(),
      quantity: z.number().int().min(1).max(100),
      box_pieces: z.array(z.guid()).min(1).max(MAX_BOX_SLOTS).optional(),
      gift_wrap: z.literal(true).optional(),
    }),
  )
  // As many as the checkout takes in one order.
  .max(100) satisfies z.ZodType<GroupLine[]>;

const lineId = (line: GroupLine) => `${line.product_id}:${line.variant_id ?? ""}:${cartLineKey(line) ?? ""}`;

/** Everybody's parts as one order: what several of them took is one line. */
export function mergeParts(parts: readonly (readonly GroupLine[])[]): GroupLine[] {
  const merged = new Map<string, GroupLine>();
  for (const line of parts.flat()) {
    const id = lineId(line);
    merged.set(id, { ...line, quantity: line.quantity + (merged.get(id)?.quantity ?? 0) });
  }
  return [...merged.values()];
}

/** What each person gets of an order that may take less than they asked for: whoever joined first is served first. `taken` runs alongside `mergeParts`. */
export function shareOut(parts: readonly (readonly GroupLine[])[], merged: readonly GroupLine[], taken: readonly number[]): { at: number; asked: number; quantity: number }[][] {
  const at = new Map(merged.map((line, i) => [lineId(line), i]));
  const left = [...taken];
  return parts.map((part) =>
    part.map((line) => {
      const i = at.get(lineId(line)) ?? -1;
      const quantity = Math.min(line.quantity, left[i] ?? 0);
      left[i] -= quantity;
      return { at: i, asked: line.quantity, quantity };
    }),
  );
}

/** A short mark of what the order would take: another one as soon as a piece, a quantity or a price changes. */
export function groupMark(merged: readonly GroupLine[], taken: readonly number[], prices: readonly number[]): string {
  return hashToBucket(JSON.stringify(merged.map((line, i) => [lineId(line), taken[i], prices[i]])), 0x7fffffff).toString(36);
}
