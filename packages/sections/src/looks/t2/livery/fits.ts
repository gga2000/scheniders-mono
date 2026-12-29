// The cars a product fits, as the merchant wrote them on it. Server-safe.

import { CAR_FIT_KEY } from "@scheniders/shared";
import type { Product } from "../../../types";

/** The product's line of cars (shared/car-fit.ts reads it), "" when none is written. */
export function carFitLine(p: Pick<Product, "attributes">): string {
  const a = p.attributes?.find((x) => x.def.key === CAR_FIT_KEY);
  return a?.kind === "text" ? (a.value.ar || a.value.en || "").trim() : "";
}
