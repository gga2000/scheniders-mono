"use client";

import { useEffect, useMemo, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { matchesAllTokens, searchTokens } from "@scheniders/shared/arabic-search";
import { formatPrice } from "@scheniders/sections/helpers/format";
import { MaterialIcon } from "@scheniders/sections/helpers/primitives";
import { readingRowClass, readingTextClass } from "@scheniders/sections/helpers/reading";
import { SOFT_FIELD } from "@scheniders/sections/helpers/soft-commerce";
import { cn } from "@scheniders/sections/helpers/utils";
import type { PickerProduct } from "@/lib/order-page-view";
import { Choices, type Say } from "./parts";
import { ERROR_LINE, S } from "./strings";
import { fetchPicker } from "./use-order-page";

export interface Picked {
  product: PickerProduct;
  /** Null until a size is chosen, and always null when it has none. */
  variantId: string | null;
}

export const pickedPrice = (p: Picked): number => p.product.variants.find((v) => v.id === p.variantId)?.price ?? p.product.price;
export const pickedReady = (p: Picked | null): p is Picked => p !== null && (p.product.variants.length === 0 || p.variantId !== null);

/** The store's products as a short list; tapping one opens its sizes. */
export function ProductPicker({
  tenantId,
  locale,
  t,
  picked,
  onPick,
}: {
  tenantId: string;
  locale: LocaleCode;
  t: Say;
  picked: Picked | null;
  onPick: (picked: Picked) => void;
}) {
  const [products, setProducts] = useState<PickerProduct[] | "loading" | "failed">("loading");
  const [query, setQuery] = useState("");
  useEffect(() => {
    let active = true;
    void fetchPicker(tenantId).then((list) => {
      if (active) setProducts(list ?? "failed");
    });
    return () => {
      active = false;
    };
  }, [tenantId]);
  const shown = useMemo(() => {
    const tokens = searchTokens(query);
    return Array.isArray(products) ? products.filter((p) => matchesAllTokens(p.name, tokens)) : [];
  }, [products, query]);

  if (products === "loading") return <p className="py-6 text-center font-bk-body text-sm text-bk-ink-soft">{t(S.loading)}</p>;
  if (products === "failed") return <p role="alert" className="py-6 text-center font-bk-body text-sm font-bold text-bk-danger">{t(ERROR_LINE.server)}</p>;
  return (
    <div>
      {products.length > 6 ? (
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t(S.search)}
          aria-label={t(S.search)}
          className={cn(SOFT_FIELD, "mb-3", readingTextClass(locale))}
        />
      ) : null}
      {shown.length === 0 ? <p className="py-6 text-center font-bk-body text-sm text-bk-ink-soft">{t(S.nothingFound)}</p> : null}
      <ul className="max-h-[42dvh] divide-y divide-bk-divider overflow-y-auto overscroll-contain rounded-bk-card border-bk border-bk-divider">
        {shown.map((p) => {
          const current = picked?.product.id === p.id;
          return (
            <li key={p.id} className={current ? "bg-bk-surface-alt" : undefined}>
              <button
                type="button"
                aria-pressed={current}
                onClick={() => onPick({ product: p, variantId: null })}
                className={cn("flex min-h-[64px] w-full items-center gap-3 px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-bk-focus", readingRowClass(locale))}
              >
                <LineImage src={p.image_url} />
                <span className={cn("min-w-0 flex-1", readingTextClass(locale))}>
                  <span className="line-clamp-2 block font-bk-body text-sm font-bold">{p.name}</span>
                  <span className="block font-bk-body text-[13px] tabular-nums text-bk-ink-soft">
                    <bdi>{formatPrice(p.price, locale)}</bdi>
                  </span>
                </span>
                <MaterialIcon name={current ? "check_circle" : "add"} className="shrink-0 text-2xl" />
              </button>
              {current && p.variants.length > 0 ? (
                <div className="px-3 pb-3">
                  <Choices
                    label={t(S.pickSize)}
                    locale={locale}
                    value={picked.variantId}
                    onPick={(id) => onPick({ product: p, variantId: id })}
                    options={p.variants.map((v) => ({ value: v.id, label: v.name, ...(v.price !== p.price ? { note: formatPrice(v.price, locale) } : {}) }))}
                  />
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** A small square photo, or a parcel when the piece has none. */
export function LineImage({ src }: { src: string | null }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- merchant photos come from any host; a 48px thumbnail needs no optimizer round trip
    <img src={src} alt="" width={48} height={48} loading="lazy" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
  ) : (
    <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-bk-ink/[0.06]">
      <MaterialIcon name="package_2" className="text-xl text-bk-ink-soft" />
    </span>
  );
}
