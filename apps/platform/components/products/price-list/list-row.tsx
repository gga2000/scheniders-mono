"use client";

import { memo } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Check, GripVertical } from "lucide-react";
import { productSoldBy, unitName, type PriceListKind } from "@scheniders/shared";
import { AmountInput } from "@/components/products/amount-input";
import { IqdInput } from "@/components/products/editor/iqd-input";
import { ProductThumb } from "@/components/products/product-thumb";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { priceWarning, waitsForPrice, type PriceListRow } from "@/lib/price-list";
import { cn, formatCount } from "@/lib/utils";
import type { ListedProduct } from "./use-listed-products";

interface ListRowProps {
    kind: PriceListKind;
    row: PriceListRow;
    listed: ListedProduct;
    /** Off while a search hides some of the rows between two places. */
    canMove: boolean;
    onChange: (id: string, patch: Partial<PriceListRow>) => void;
}

const MOST_PIECES = 10_000;

const BOX =
    "h-9 rounded-[10px] border border-[var(--card-border)] bg-[var(--card-bg)] text-center text-sm tabular-nums text-foreground outline-none transition-colors focus:border-[var(--ink)] disabled:border-transparent dark:focus:border-white/60";

/** One product of the shop: ticked it is on the list, dragged it changes place. */
export const ListRow = memo(function ListRow({ kind, row, listed, canMove, onChange }: ListRowProps) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: row.id, disabled: !canMove });
    const { product, retail } = listed;
    const wholesale = kind === "wholesale";
    const waits = waitsForPrice(kind, row);
    const warning = wholesale && row.on ? priceWarning(row.price, retail.price, product.cost) : null;
    const store = wholesale && t("priceList.storePrice", { price: formatCount(retail.price) });
    const by = productSoldBy(retail);
    const setMin = (min: number) => onChange(row.id, { min: Math.min(min, MOST_PIECES) });
    const minBox = { "aria-label": t("priceList.minOf", { name: retail.name }), className: cn(BOX, "w-full", !row.on && "opacity-50") };

    return (
        <li
            ref={setNodeRef}
            style={{ transform: CSS.Transform.toString(transform), transition }}
            data-price-list-row={row.on ? "on" : "off"}
            className={cn("flex h-[62px] items-center gap-2.5 bg-[var(--card-bg)] pe-4 ps-2", isDragging && "relative z-10 rounded-2xl shadow-lg")}
        >
            <button
                type="button"
                ref={setActivatorNodeRef}
                {...attributes}
                {...listeners}
                disabled={!canMove}
                aria-label={t("priceList.move", { name: retail.name })}
                className={cn("grid h-9 w-6 shrink-0 cursor-grab place-items-center text-foreground/30 hover:text-foreground active:cursor-grabbing", !canMove && "invisible")}
            >
                <GripVertical className="h-4 w-4" aria-hidden />
            </button>
            <button
                type="button"
                role="checkbox"
                aria-checked={row.on}
                aria-label={retail.name}
                onClick={() => onChange(row.id, { on: !row.on })}
                className="group flex min-w-0 flex-1 items-center gap-3 text-left disabled:cursor-default"
            >
                <span
                    className={cn(
                        "grid h-[22px] w-[22px] shrink-0 place-items-center rounded-[7px] border-[1.5px] transition-colors",
                        row.on ? "border-[#1e1a16] bg-[#1e1a16] text-[#efff00] max-md:text-white dark:border-primary dark:bg-primary dark:text-primary-foreground" : "border-foreground/25 group-hover:border-foreground/60",
                    )}
                >
                    {row.on && <Check className="h-3.5 w-3.5" strokeWidth={3.2} aria-hidden />}
                </span>
                <span className={cn("relative h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-[var(--background)]", !row.on && "opacity-60")}>
                    {product.image_url && <ProductThumb src={product.image_url} alt="" sizes="44px" />}
                </span>
                <span className="min-w-0 flex-1">
                    <span dir="auto" className={cn("block truncate text-left text-[15px] font-semibold leading-tight", row.on ? "text-foreground" : "text-muted")}>
                        {retail.name}
                    </span>
                    {waits || warning ? (
                        <span dir={dir} className={cn("mt-0.5 block truncate text-left text-xs font-semibold", warning === "belowCost" ? "text-[#c02032] dark:text-[#ff8a94]" : "text-[#8a5a0a] dark:text-[#ffd29a]")}>
                            {t(`priceList.warn.${warning ?? "needsPrice"}`)}
                        </span>
                    ) : (
                        <span dir={dir} className="mt-0.5 block truncate text-left text-xs text-muted">
                            {[retail.detail, store, retail.soldOut && t("priceList.soldOut")].filter(Boolean).map((part, i) => (
                                <span key={String(part)}>
                                    {i > 0 && " · "}
                                    <bdi>{part}</bdi>
                                </span>
                            ))}
                        </span>
                    )}
                </span>
            </button>
            {wholesale ? (
                <span className="flex shrink-0 items-center gap-2">
                    <span className="relative w-14">
                        {by ? (
                            <>
                                <AmountInput steps={row.min} step={by.step} onSteps={setMin} placeholder={String(by.step)} {...minBox} />
                                <span className="absolute inset-x-0 top-full text-center text-[10px] leading-3 text-muted">{unitName(by.unit, language === "ar" ? "ar" : "en")}</span>
                            </>
                        ) : (
                            <IqdInput value={row.min} onChange={setMin} placeholder="1" {...minBox} />
                        )}
                    </span>
                    <span className="w-24">
                        <IqdInput
                            value={row.price}
                            // A price typed on a product that is off puts it on the list.
                            onChange={(price) => onChange(row.id, { price: Math.min(price, 100_000_000), ...(price > 0 && !row.on && { on: true }) })}
                            aria-label={t("priceList.priceOf", { name: retail.name })}
                            placeholder=""
                            className={cn(BOX, "w-full font-bold", waits && "border-[#e9a23b] dark:border-[#ffd29a]", !row.on && "opacity-50")}
                        />
                    </span>
                </span>
            ) : (
                <span className={cn("shrink-0 text-base font-bold tabular-nums", row.on ? "text-foreground" : "text-muted")}>{formatCount(retail.price)}</span>
            )}
        </li>
    );
});
