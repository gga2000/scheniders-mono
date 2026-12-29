"use client";

// The shopper's picks on a product page, one per option (colour, size…), and
// the variant they name. The variant is chosen only when every option has a
// pick (nothing is picked for the shopper), and then written to the shared
// variant store the buying sections and the gallery read. Picking a colour
// shows that colour's photo straight away.

import { useEffect, useMemo, useState } from "react";
import type { Product } from "../types";
import { optionRows, variantForPicks, type OptionRow } from "./variant-axes";
import { useVariantStore } from "./variant-store";

export type AxisPicks = Record<string, string | null>;

/** `start` holds what needs no asking (an option with one value), when the
 *  caller settles those itself. */
export function useAxisPicks(product: Product, start?: AxisPicks) {
  const productId = product.id;
  const variants = useMemo(() => product.variants ?? [], [product.variants]);
  const selectedId = useVariantStore((s) => s.selected[productId] ?? null);
  const select = useVariantStore((s) => s.select);
  const setPreview = useVariantStore((s) => s.setPreview);
  const registerPicker = useVariantStore((s) => s.registerPicker);
  const sharePicks = useVariantStore((s) => s.setPicks);

  // Start from a choice made elsewhere on the page (the buy box), never from a default.
  const [picks, setPicks] = useState<AxisPicks>(() => {
    const v = variants.find((x) => x.id === selectedId);
    return { ...start, ...(v?.option_values ?? {}) };
  });

  const rows = useMemo(() => optionRows(product, picks), [product, picks]);
  useEffect(() => {
    sharePicks(productId, Object.fromEntries(rows.map((row) => [row.name, picks[row.name] ?? null])));
  }, [productId, rows, picks, sharePicks]);
  const showsOptions = rows.length > 0;

  useEffect(() => {
    if (!showsOptions) return;
    return registerPicker(productId);
  }, [productId, showsOptions, registerPicker]);

  const chosen = useMemo(() => variantForPicks(variants, picks), [variants, picks]);
  const chosenLeft = chosen ? Math.max(0, (chosen.stock_quantity ?? 0) - (chosen.reserved_quantity ?? 0)) : 0;
  useEffect(() => {
    select(productId, chosen && chosenLeft > 0 ? chosen.id : null);
  }, [productId, chosen, chosenLeft, select]);

  const pick = (row: OptionRow, value: OptionRow["values"][number]) => {
    const off = picks[row.name] === value.label;
    setPicks((p) => ({ ...p, [row.name]: off ? null : value.label }));
    if (row.kind === "colour") setPreview(productId, off ? null : value.image);
  };

  return { rows, picks, pick, chosen, chosenLeft };
}
