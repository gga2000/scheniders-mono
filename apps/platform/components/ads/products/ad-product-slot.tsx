"use client";

import { useState } from "react";
import { Check, Layers, Plus, Store } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui/popover";
import { ProductThumb } from "@/components/offers/offers-ui";
import { ProductSearch } from "@/components/offers/product-search";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { AdLinkChange } from "@/hooks/use-ad-products";
import { cn } from "@/lib/utils";
import type { AdsRow } from "../page/ads-rows";
import type { AdsAndProducts, RowProduct } from "./use-ads-and-products";

interface AdProductSlotProps {
    row: AdsRow;
    answer: RowProduct;
    known: AdsAndProducts;
}

const TILE = "grid size-8 shrink-0 place-items-center rounded-lg bg-stone-500/10 text-muted";

/** The product an ad sells: Fermi's guess waits for a tick, and a press opens the shop's products. */
export function AdProductSlot({ row, answer, known }: AdProductSlotProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [open, setOpen] = useState(false);
    const { sells, product, guessed } = answer;
    const { link } = known;

    const face =
        product !== null ? (
            <>
                <ProductThumb src={product.image_url} size={32} className="rounded-lg" />
                <span className="min-w-0 truncate" dir="auto" title={product.name}>{product.short_name?.trim() || product.name}</span>
            </>
        ) : sells.kind === "store" ? (
            <>
                <span className={TILE}><Store className="size-4" aria-hidden="true" /></span>
                <span dir={dir}>{t("adsPage.product.store")}</span>
            </>
        ) : sells.kind === "mixed" ? (
            <>
                <span className={TILE}><Layers className="size-4" aria-hidden="true" /></span>
                <span dir={dir}>{t("adsPage.product.mixed")}</span>
            </>
        ) : sells.kind === "product" ? (
            <span className="text-muted" dir={dir}>{t("adsPage.product.gone")}</span>
        ) : link === null ? (
            <span className="text-muted">—</span>
        ) : (
            <>
                <span className={TILE}><Plus className="size-4" aria-hidden="true" /></span>
                <span className="text-muted" dir={dir}>{t("adsPage.product.pick")}</span>
            </>
        );

    if (link === null) {
        return <span className="flex max-w-[230px] items-center gap-2 text-left text-[13.5px]" data-sells={sells.kind}>{face}</span>;
    }

    const save = (change: AdLinkChange) => {
        setOpen(false);
        link([change]);
    };
    const waiting = sells.kind === "unknown";
    const confirm = guessed && product !== null ? () => save({ id: row.id, sells: "product", productId: product.id }) : null;

    return (
        <div className="flex items-center gap-1.5" data-sells={sells.kind} data-guessed={guessed || undefined}>
            <Popover open={open} onOpenChange={setOpen}>
                <PopoverTrigger asChild>
                    <button
                        type="button"
                        disabled={known.linking}
                        className={cn(
                            "flex min-h-11 max-w-[230px] items-center gap-2 rounded-xl border px-1.5 py-1 pr-3 text-left text-[13.5px] transition-colors disabled:opacity-60",
                            waiting ? "border-dashed border-stone-400/60 hover:border-foreground" : "border-transparent hover:border-[var(--card-border)]",
                            guessed && "text-muted",
                        )}
                        data-testid={`ad-product-${row.id}`}
                    >
                        {face}
                    </button>
                </PopoverTrigger>
                <PopoverContent align="start" sideOffset={6} className="w-[360px] rounded-2xl border-[var(--card-border)] bg-[var(--card-bg)] p-3 shadow-xl">
                    <p className="px-1 text-left text-[14px] font-semibold text-foreground" dir={dir}>{t("adsPage.product.ask")}</p>
                    <p className="mb-2.5 mt-0.5 px-1 text-left text-[12.5px] leading-relaxed text-muted" dir={dir}>
                        {row.under.length > 1 ? t("adsPage.product.askAll", { count: row.under.length }) : t("adsPage.product.askSub")}
                    </p>
                    <ProductSearch
                        products={known.products}
                        onPickProduct={(productId) => save({ id: row.id, sells: "product", productId })}
                        onClose={() => setOpen(false)}
                    />
                    <div className="mt-2 flex items-center justify-between gap-3 px-1">
                        <button
                            type="button"
                            onClick={() => save({ id: row.id, sells: "store" })}
                            className="inline-flex min-h-10 items-center gap-2 text-[13px] font-medium text-foreground underline decoration-foreground/30 underline-offset-4 hover:decoration-current"
                        >
                            <Store className="size-4" aria-hidden="true" />
                            <span dir={dir}>{t("adsPage.product.storePick")}</span>
                        </button>
                        {(sells.kind === "product" || sells.kind === "store") && sells.own && (
                            <button type="button" onClick={() => save({ id: row.id, sells: "nothing" })} className="min-h-10 text-[13px] font-medium text-muted hover:text-foreground">
                                {t("adsPage.product.clear")}
                            </button>
                        )}
                    </div>
                </PopoverContent>
            </Popover>
            {confirm && (
                <button
                    type="button"
                    onClick={confirm}
                    disabled={known.linking}
                    title={t("adsPage.product.confirm")}
                    aria-label={t("adsPage.product.confirm")}
                    className="grid size-9 shrink-0 place-items-center rounded-full border border-[var(--card-border)] text-foreground transition-colors hover:border-emerald-600 hover:bg-emerald-600 hover:text-white disabled:opacity-60"
                    data-testid={`ad-confirm-${row.id}`}
                >
                    <Check className="size-4" aria-hidden="true" />
                </button>
            )}
        </div>
    );
}
