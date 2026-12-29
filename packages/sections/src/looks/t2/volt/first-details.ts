import { z } from "zod";
import type { Spec } from "../kit";
import { READOUT_HOLDS } from "./readout";

/** The details the shop wants read first, by key and in its order. */
export const firstDetails = z.array(z.string()).max(READOUT_HOLDS).optional().catch(undefined);

/** A product's details with the shop's first ones in front. One the product
 *  does not have leaves its place to the next. */
export function inShopOrder<T extends Pick<Spec, "key">>(specs: readonly T[], first: readonly string[] = []): T[] {
  const place = (s: T) => (first.includes(s.key) ? first.indexOf(s.key) : first.length);
  return [...specs].sort((a, b) => place(a) - place(b));
}
