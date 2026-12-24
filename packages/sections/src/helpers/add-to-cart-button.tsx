"use client";

import type { ComponentProps } from "react";
import { ChunkyButton } from "./primitives";
import { useEarlyTap } from "./use-early-tap";

/** The chunky "add to cart" button: `onAdd` also runs for a tap made before
 *  the page's scripts did (use-early-tap.ts). */
export function AddToCartButton({
  onAdd,
  ...props
}: Omit<ComponentProps<typeof ChunkyButton>, "onClick" | "type"> & { onAdd: () => void }) {
  const earlyTap = useEarlyTap(onAdd);
  return <ChunkyButton type="button" onClick={onAdd} {...earlyTap} {...props} />;
}
