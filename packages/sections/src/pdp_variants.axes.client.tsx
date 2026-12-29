"use client";

// =====================================================================
// pdp_variants — layout "axes": one row per option (colour, size…)
// =====================================================================
// Clothing is picked colour first, then size. Each option the product's
// variants carry is its own row: the colour as swatches with their names,
// the rest as chips. A value that cannot be bought with the other picks is
// disabled and struck through, never hidden. The variant is chosen only
// when every row has a pick (nothing is picked for the shopper), and then
// written to the shared variant store the buying sections read. Picking a
// colour shows that colour's photo in the gallery straight away. A shop can
// have the colours themselves shown as their photos instead of dots.
// Under the rows, one honest line from real stock when the choice is low.
// =====================================================================

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import type { LocaleCode } from "@scheniders/shared";
import type { Product } from "./types";
import { boutiqueString } from "./helpers/boutique-strings";
import { isOptimizableImageHost } from "./helpers/image";
import { readsRtl } from "./helpers/reading";
import { cn, PRESSABLE } from "./helpers/utils";
import { COLOUR_TILE_SIZES, optionRows, variantForPicks } from "./helpers/variant-axes";
import { useVariantStore, variantPickerAnchor } from "./helpers/variant-store";

/** Every colour with a photo has one of its own: the same photo on two of them would say nothing. */
function ownPhotos(values: { image: string | null }[]): boolean {
  const photos = values.flatMap((v) => (v.image ? [v.image] : []));
  return photos.length > 1 && new Set(photos).size === photos.length;
}

export function VariantAxes({
  product,
  locale,
  lowStockThreshold,
  colourPhotos = false,
}: {
  product: Product;
  locale: LocaleCode;
  lowStockThreshold: number;
  colourPhotos?: boolean;
}) {
  const productId = product.id;
  const variants = useMemo(() => product.variants ?? [], [product.variants]);
  const selectedId = useVariantStore((s) => s.selected[productId] ?? null);
  const select = useVariantStore((s) => s.select);
  const setPreview = useVariantStore((s) => s.setPreview);
  const registerPicker = useVariantStore((s) => s.registerPicker);
  const sharePicks = useVariantStore((s) => s.setPicks);

  // Start from a choice made elsewhere on the page (the buy box), never from a default.
  const [picks, setPicks] = useState<Record<string, string | null>>(() => {
    const v = variants.find((x) => x.id === selectedId);
    return { ...(v?.option_values ?? {}) };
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

  if (!showsOptions) return null;

  const pick = (name: string, label: string, image: string | null, colour: boolean) => {
    setPicks((p) => ({ ...p, [name]: p[name] === label ? null : label }));
    if (colour) setPreview(productId, picks[name] === label ? null : image);
  };

  return (
    // One column with the photo, the name and the button on a wide screen,
    // read from the reader's side: the document is LTR in every locale, so
    // the column takes the reading direction (the first colour and the
    // smallest size sit on the right in Arabic).
    <section data-variant-axes className="px-4 py-4" {...variantPickerAnchor(productId)}>
      <div className={cn("mx-auto flex max-w-xl flex-col gap-bk-md", readsRtl(locale) && "[direction:rtl]")}>
        {rows.map((row) => (
          <div key={row.name} role="group" aria-label={row.name}>
            <p data-ask={picks[row.name] || !row.values.some((v) => v.available) ? undefined : boutiqueString("choose", locale)} className="mb-2 flex items-baseline gap-2 font-bk-body text-sm text-bk-ink">
              <b className="font-bold">{row.name}</b>
              {picks[row.name] && <span className="text-bk-ink-soft">{picks[row.name]}</span>}
            </p>
            <div className="flex flex-wrap gap-2">
              {row.values.map((v) => {
                const on = picks[row.name] === v.label;
                const common = {
                  type: "button" as const,
                  "data-axis-value": v.label,
                  "aria-pressed": on,
                  disabled: !v.available,
                  "aria-label": v.available ? v.label : boutiqueString("unavailable", locale, { label: v.label }),
                  onClick: () => pick(row.name, v.label, v.image, row.kind === "colour"),
                };
                if (row.kind === "colour") {
                  const asPhoto = colourPhotos && ownPhotos(row.values);
                  const dot = (
                    <span
                      aria-hidden="true"
                      className="h-5 w-5 rounded-full"
                      style={{ backgroundColor: v.hex ?? undefined, boxShadow: "inset 0 0 0 1px rgb(0 0 0 / 0.15)" }}
                    />
                  );
                  return (
                    <button
                      key={v.label}
                      {...common}
                      className={cn(
                        "inline-flex min-h-11 items-center gap-2 border font-bk-body text-sm",
                        asPhoto ? "flex-col rounded-2xl p-2" : "rounded-full px-3",
                        PRESSABLE,
                        !v.available && "line-through opacity-40",
                      )}
                      style={{
                        borderColor: on ? "var(--bk-ink, #15171a)" : "var(--bk-divider, rgb(21 23 26 / 0.12))",
                        boxShadow: on ? "inset 0 0 0 1px var(--bk-ink, #15171a)" : undefined,
                        backgroundColor: "var(--bk-surface, #ffffff)",
                        color: "var(--bk-ink, #15171a)",
                      }}
                    >
                      {asPhoto ? (
                        <span data-axis-photo className="relative grid h-20 w-[4.5rem] place-items-center overflow-hidden rounded-xl">
                          {v.image ? <Image src={v.image} alt="" fill sizes={COLOUR_TILE_SIZES} unoptimized={!isOptimizableImageHost(v.image)} className="object-cover" /> : dot}
                        </span>
                      ) : (
                        dot
                      )}
                      {asPhoto ? <span data-axis-name>{v.label}</span> : v.label}
                    </button>
                  );
                }
                return (
                  <button
                    key={v.label}
                    {...common}
                    className={cn(
                      "inline-flex h-12 min-w-12 items-center justify-center rounded-full border px-3 font-bk-body text-sm font-semibold tabular-nums",
                      PRESSABLE,
                      !v.available && "line-through opacity-40",
                    )}
                    style={{
                      borderColor: on ? "var(--bk-ink, #15171a)" : "var(--bk-divider, rgb(21 23 26 / 0.12))",
                      backgroundColor: on ? "var(--bk-ink, #15171a)" : "var(--bk-surface, #ffffff)",
                      color: on ? "var(--bk-surface, #ffffff)" : "var(--bk-ink, #15171a)",
                    }}
                  >
                    <bdi>{v.label}</bdi>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        <p data-axes-stock aria-live="polite" className="min-h-5 font-bk-body text-sm" style={{ color: "var(--bk-danger-text, #9a3b1e)" }}>
          {chosen && chosenLeft > 0 && chosenLeft <= lowStockThreshold
            ? boutiqueString("left_in_size", locale, { count: chosenLeft })
            : null}
        </p>
      </div>
    </section>
  );
}
