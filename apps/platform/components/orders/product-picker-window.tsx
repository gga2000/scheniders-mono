"use client";

import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLineAmount } from "@/hooks/use-line-amount";
import type { ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { FocusReturnContent } from "@scheniders/ui/focus-return";
import { Package, Search, X, Check, Plus, Minus, ChevronDown, ChevronLeft, Layers, Zap } from "lucide-react";
import { cn, formatIQD } from "@/lib/utils";
import type { Product } from "@/lib/supabase";
import type { ProductVariant } from "@/types/product";
import { useLanguage } from "@/hooks/use-language";
import { sellableVariants } from "@/lib/orders/order-catalogue";
import { ReadFailed } from "@/components/ui/read-failed";
import { MatchedName, unitLine, useStockLeft } from "./product-picker-parts";
import { pickerLineKey, type PickerLine, type ProductPickerModel } from "./use-product-picker";

/** The product list as the computer draws it: a window over the order. */
export function ProductPickerWindow({ open, picker }: { open: boolean; picker: ProductPickerModel }) {
    const { t } = useLanguage();
    const amount = useLineAmount();
    const {
        search, setSearch, tokens, isSearching, loading, failed, refetch, mainProducts, fillerProducts, unitsSold, soldCount, showParts,
        totalShown, setFillerOpen, fillerExpanded, selectedFillerCount, lines, expanded, toggleProduct, setQuantity, setOpenBox,
        totalSelected, totalPieces, totalValue, confirm, close,
    } = picker;

    /** Quantity stepper and remove button of one picked line. */
    const lineControls = ({ product, quantity }: PickerLine, label: string) => (
        <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center bg-white border border-[var(--card-border)] rounded-lg overflow-hidden">
                <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setQuantity(product, null, Math.max(1, quantity - 1)); }}
                    className="w-8 h-8 flex items-center justify-center text-gray-500 hover:bg-gray-100 transition-colors"
                >
                    <Minus className="w-3.5 h-3.5" />
                </button>
                <span className={cn("text-center text-sm font-bold", label === String(quantity) ? "w-8" : "min-w-[4.5rem] px-1 whitespace-nowrap")} data-testid="picker-line-qty">{label}</span>
                <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setQuantity(product, null, quantity + 1); }}
                    className="w-8 h-8 flex items-center justify-center text-gray-500 hover:bg-gray-100 transition-colors"
                >
                    <Plus className="w-3.5 h-3.5" />
                </button>
            </div>
            <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setQuantity(product, null, 0); }}
                className="w-8 h-8 rounded-lg bg-red-100 text-red-600 hover:bg-red-200 flex items-center justify-center transition-colors"
            >
                <X className="w-4 h-4" />
            </button>
        </div>
    );

    /** A product sold in sizes: its row opens chips, one per size or colour, each picked on its own. */
    const renderVariantRow = (product: Product, variants: ProductVariant[]) => {
        const isOpen = expanded.has(product.id);
        const picked = variants
            .map((variant) => ({ variant, key: pickerLineKey(product.id, variant.id) }))
            .filter(({ key }) => lines.has(key));
        return (
            <div
                key={product.id}
                className={cn(
                    "rounded-xl transition-all",
                    picked.length > 0 ? PICKED_ROW : isOpen ? "bg-[var(--background)]" : "",
                )}
                data-testid="picker-variant-product"
            >
                <button
                    type="button"
                    onClick={() => toggleProduct(product)}
                    aria-expanded={isOpen}
                    className="w-full flex items-center gap-3 p-2.5 rounded-xl text-start hover:bg-[var(--background)] transition-colors"
                >
                    <ProductThumb product={product} />
                    <span className="flex-1 min-w-0">
                        <span dir="auto" data-testid="picker-name" className="line-clamp-2 text-left text-[13.5px] font-bold leading-snug text-foreground"><MatchedName name={product.name} tokens={tokens} /></span>
                        <span className="block text-[11px] text-muted">
                            {isOpen ? t("orders.productPicker.pickVariant") : t("orders.productPicker.variantCount", { count: String(variants.length) })}
                        </span>
                    </span>
                    {isOpen
                        ? <ChevronDown className="w-4 h-4 text-muted shrink-0" />
                        : <ChevronLeft className="w-4 h-4 text-muted shrink-0" />}
                </button>
                {isOpen && (
                    // Size grid (many-item board, idea 5): every size with its shelf count and its
                    // own number, so «2 M, 1 L» is two taps on the plus, not three trips.
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(92px,1fr))] gap-1.5 px-2.5 pb-2.5" data-testid="picker-size-grid">
                        {variants.map((variant) => {
                            const key = pickerLineKey(product.id, variant.id);
                            const left = (variant.stock_quantity ?? 0) - (variant.reserved_quantity ?? 0);
                            const quantity = lines.get(key)?.quantity ?? 0;
                            return (
                                <div
                                    key={variant.id}
                                    data-testid="picker-size-cell"
                                    className={cn(
                                        "flex flex-col items-stretch gap-1 rounded-lg border p-1.5 transition-colors",
                                        quantity > 0
                                            ? "border-green-600 bg-green-50 dark:bg-green-500/10"
                                            : left > 0
                                              ? "border-[var(--card-border)] bg-white dark:bg-white/5"
                                              : "border-dashed border-gray-300 bg-white text-gray-400 dark:bg-white/5",
                                    )}
                                >
                                    <button type="button" onClick={() => setQuantity(product, variant, quantity + 1)} className="text-start">
                                        <span dir="auto" className="block truncate text-sm font-bold leading-tight">{variant.name}</span>
                                        <span className={cn("block text-[11px] tabular-nums leading-tight", left > 0 ? "text-gray-500 dark:text-muted-foreground" : "text-red-500")}>
                                            {left > 0 ? t("orders.productPicker.variantLeft", { count: String(left) }) : t("orders.productPicker.variantSoldOut")}
                                        </span>
                                    </button>
                                    <div className="flex h-7 items-center justify-between rounded-md border border-[var(--card-border)] bg-white dark:bg-transparent">
                                        <button type="button" disabled={quantity === 0} onClick={() => setQuantity(product, variant, quantity - 1)} aria-label={t("manyItems.size.less", { size: variant.name })} className="flex h-7 w-7 items-center justify-center text-gray-500 hover:text-foreground disabled:opacity-30">
                                            <Minus className="h-3 w-3" />
                                        </button>
                                        <span className={cn("text-sm font-extrabold tabular-nums", quantity > 0 ? "text-green-700 dark:text-green-400" : "text-gray-400")} data-testid="picker-size-qty">{quantity}</span>
                                        <button type="button" onClick={() => setQuantity(product, variant, quantity + 1)} aria-label={t("manyItems.size.more", { size: variant.name })} className="flex h-7 w-7 items-center justify-center text-gray-500 hover:text-foreground">
                                            <Plus className="h-3 w-3" />
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
                {!isOpen && picked.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 px-2.5 pb-2.5" data-testid="picker-variant-line">
                        {picked.map(({ variant, key }) => (
                            <span key={key} dir="auto" className="rounded-full bg-green-600 px-2 py-0.5 text-xs font-bold text-white tabular-nums">
                                {variant.name} ×{lines.get(key)?.quantity ?? 0}
                            </span>
                        ))}
                    </div>
                )}
            </div>
        );
    };

    // One renderer for both lists — main stock and filler rows are identical;
    // only where they sit differs.
    const renderRow = (product: Product) => {
        const variants = sellableVariants(product);
        if (variants.length > 0) return renderVariantRow(product, variants);
        const line = lines.get(product.id);
        const sold = unitsSold?.get(product.id) ?? 0;

        return (
            <div
                key={product.id}
                data-testid="picker-row"
                data-picked={line ? "" : undefined}
                className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-[14px] px-2.5 py-2 transition-colors",
                    line ? PICKED_ROW : "hover:bg-[var(--background)]",
                )}
                onClick={() => !line && toggleProduct(product)}
            >
                <ProductThumb product={product} />

                <div className="min-w-0 flex-1">
                    {/* The whole name, on two lines if it needs them: a cut name hides which of two perfumes this is. */}
                    <p dir="auto" data-testid="picker-name" className="line-clamp-2 text-left text-[13.5px] font-bold leading-snug text-foreground"><MatchedName name={product.name} tokens={tokens} /></p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-[13px] font-bold text-foreground tabular-nums">{amount.price(unitLine(product, 1))}</span>
                        {!product.is_filler && <StockLeft product={product} />}
                        {sold > 0 && <span className="text-[11.5px] text-muted tabular-nums">{t("orders.productPicker.sold", { count: sold })}</span>}
                    </div>
                    {line && (
                        <div className="mt-1.5 flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                            <button
                                type="button"
                                onClick={() => setOpenBox(product.id, false)}
                                className={cn(
                                    "rounded-full px-2 py-0.5 text-[11px] font-semibold transition-colors",
                                    !line.isOpenBox ? "bg-green-600 text-white" : TOGGLE_OFF,
                                )}
                            >
                                {t("orderDetail.newBox")}
                            </button>
                            <button
                                type="button"
                                onClick={() => setOpenBox(product.id, true)}
                                className={cn(
                                    "rounded-full px-2 py-0.5 text-[11px] font-semibold transition-colors",
                                    line.isOpenBox ? "bg-amber-500 text-white" : TOGGLE_OFF,
                                )}
                            >
                                {t("orderDetail.openBox")}{product.open_box_quantity > 0 ? ` (${product.open_box_quantity})` : ""}
                            </button>
                        </div>
                    )}
                </div>

                {line ? (
                    lineControls(line, amount.stepper(unitLine(product, line.quantity)))
                ) : (
                    <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); toggleProduct(product); }}
                        aria-label={t("orders.quickAdd.add", { name: product.name })}
                        className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] bg-green-100 text-green-700 transition-colors hover:bg-green-200"
                    >
                        <Plus className="h-4 w-4" />
                    </button>
                )}
            </div>
        );
    };

    /** The title of a part of the list. */
    const partTitle = (label: string, count?: number, icon?: ReactNode) => (
        <div className="flex items-center gap-1.5 px-2.5 pb-1 pt-2.5 text-[11.5px] font-bold text-muted">
            {icon}
            <span>{label}</span>
            {count !== undefined && <span className="ml-auto tabular-nums">{count}</span>}
        </div>
    );

    // A Radix dialog, not a bare body portal: opened over another Radix
    // dialog (order details, the Replace sheet) it joins that dialog's layer
    // stack, so it receives pointer events and focus instead of passing
    // clicks through to the dialog underneath.
    return (
        <DialogPrimitive.Root open={open} onOpenChange={(o) => { if (!o) close(); }}>
            <DialogPrimitive.Portal>
                <DialogPrimitive.Overlay className="fixed inset-0 z-[9999] bg-black/50 data-[state=open]:animate-fade-in" />
                <FocusReturnContent
                    aria-describedby={undefined}
                    className="fixed left-1/2 top-1/2 z-[9999] flex w-[calc(100%-2rem)] max-w-[560px] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[22px] border border-[var(--card-border)] bg-white shadow-2xl data-[state=open]:animate-fade-in"
                    style={{ maxHeight: 'min(88vh, 740px)' }}
                >
                    {/* Title and search: the cursor waits in the search box, so typing finds a product at once. */}
                    <div className="shrink-0 border-b border-[var(--card-border)] bg-white px-4 pb-3 pt-3.5">
                        <div className="flex items-center justify-between gap-3">
                            <DialogPrimitive.Title className="text-base font-bold text-foreground">{t("orders.productPicker.title")}</DialogPrimitive.Title>
                            <button
                                type="button"
                                onClick={close}
                                aria-label={t("orders.productPicker.close")}
                                className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[var(--background)] text-muted transition-colors hover:text-foreground"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                        <div className="relative mt-3">
                            <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-[17px] w-[17px] -translate-y-1/2 text-muted" />
                            <input
                                type="text"
                                dir="auto"
                                autoFocus
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder={t("orders.productPicker.search")}
                                className="h-[46px] w-full rounded-[14px] border border-[var(--card-border)] bg-[var(--background)] pl-10 pr-24 text-left text-sm font-medium text-foreground placeholder:font-normal placeholder:text-muted-foreground focus:border-gray-900 focus:bg-white focus:outline-none focus:ring-4 focus:ring-gray-900/5"
                            />
                            <span className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-1.5 text-xs text-muted tabular-nums" data-testid="picker-count">
                                {t(isSearching ? "orders.productPicker.results" : "orders.productPicker.count", { count: totalShown })}
                                {search !== "" && (
                                    <button
                                        type="button"
                                        onClick={() => setSearch("")}
                                        aria-label={t("orders.productPicker.clearSearch")}
                                        className="flex h-6 w-6 items-center justify-center rounded-full text-muted transition-colors hover:bg-[var(--card-border)] hover:text-foreground"
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                )}
                            </span>
                        </div>
                    </div>

                    {/* Product List - Scrollable */}
                    <div className="flex-1 overflow-y-auto overscroll-contain" style={{ minHeight: 0 }}>
                        {loading ? (
                            <div className="flex items-center justify-center py-12">
                                <div className="w-6 h-6 border-2 border-gray-200 border-t-green-500 rounded-full animate-spin" />
                            </div>
                        ) : failed ? (
                            <ReadFailed onRetry={refetch} />
                        ) : totalShown === 0 ? (
                            <div className="text-center py-12 text-muted">
                                <Package className="w-10 h-10 mx-auto mb-2 opacity-40" />
                                <p className="text-sm">{t("orders.productPicker.noProducts")}</p>
                            </div>
                        ) : (
                            <div className="space-y-1 p-2">
                                {showParts && partTitle(t("orders.productPicker.top"), undefined, <Zap aria-hidden="true" className="h-3.5 w-3.5" />)}
                                {(showParts ? mainProducts.slice(0, soldCount) : mainProducts).map(renderRow)}
                                {showParts && mainProducts.length > soldCount && (
                                    <>
                                        {partTitle(t("orders.productPicker.rest"), mainProducts.length - soldCount)}
                                        {mainProducts.slice(soldCount).map(renderRow)}
                                    </>
                                )}

                                {fillerProducts.length > 0 && (
                                    <div className="pt-1.5">
                                        <button
                                            type="button"
                                            onClick={() => setFillerOpen(!fillerExpanded)}
                                            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-[var(--background)] hover:bg-[var(--card-border)] transition-colors text-right"
                                        >
                                            {fillerExpanded
                                                ? <ChevronDown className="w-4 h-4 text-muted shrink-0" />
                                                : <ChevronLeft className="w-4 h-4 text-muted shrink-0" />}
                                            <Layers className="w-4 h-4 text-muted shrink-0" />
                                            <span className="flex-1 min-w-0">
                                                <span className="block text-sm font-semibold text-foreground truncate">
                                                    {t("orders.productPicker.fillerGroup")} ({fillerProducts.length})
                                                    {selectedFillerCount > 0 && (
                                                        <span className="mr-1.5 text-green-700">
                                                            • {selectedFillerCount} {t("orders.productPicker.selected")}
                                                        </span>
                                                    )}
                                                </span>
                                                <span className="block text-[11px] text-muted truncate">
                                                    {t("orders.productPicker.fillerHint")}
                                                </span>
                                            </span>
                                        </button>

                                        {fillerExpanded && (
                                            <div className="mt-1.5 space-y-1">
                                                {fillerProducts.map(renderRow)}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Footer: what is picked so far, in pieces and money. */}
                    <div className="flex shrink-0 items-center justify-between gap-3 border-t border-[var(--card-border)] bg-[var(--background)] px-4 py-3">
                        <div className="min-w-0" data-testid="picker-summary">
                            {totalSelected > 0 && (
                                <>
                                    <p className="text-[13.5px] font-bold text-foreground">{t("orders.productPicker.pieces", { count: totalPieces })}</p>
                                    <p className="text-xs text-muted tabular-nums">{formatIQD(totalValue)}</p>
                                </>
                            )}
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={close}
                                className="px-4 py-2 text-sm font-medium text-muted hover:text-foreground transition-colors"
                            >
                                {t("orders.productPicker.cancel")}
                            </button>
                            <button
                                type="button"
                                onClick={confirm}
                                disabled={totalSelected === 0}
                                className={cn(
                                    "flex h-[42px] items-center gap-2 rounded-[13px] px-5 text-sm font-bold transition-all",
                                    totalSelected > 0
                                        ? "bg-[var(--button-success)] text-white hover:bg-[var(--button-success-hover)] shadow-md"
                                        : "bg-gray-200 text-gray-400 dark:bg-white/10 dark:text-muted-foreground cursor-not-allowed"
                                )}
                            >
                                <Check className="w-4 h-4" />
                                {t("orders.productPicker.add", { count: String(totalSelected) })}
                            </button>
                        </div>
                    </div>
                </FocusReturnContent>
            </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
    );
}

function ProductThumb({ product }: { product: Product }) {
    return product.image_url ? (
        <ThumbImg
            size={44}
            src={product.image_url}
            alt=""
            loading="lazy"
            decoding="async"
            className="h-11 w-11 shrink-0 rounded-xl object-cover"
        />
    ) : (
        <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: product.tag_color || '#e5e7eb' }}
        >
            <Package className="w-5 h-5 text-white/80" />
        </div>
    );
}

/** A row or size group the order already holds. The pastel has no dark value, so dark gets its own tint. */
const PICKED_ROW = "bg-[var(--pastel-green-light)] ring-1 ring-green-300 dark:bg-green-400/10 dark:ring-green-500/40";
/** The new / open-box choice that is not the picked one. */
const TOGGLE_OFF = "bg-gray-100 text-gray-500 hover:bg-gray-200 dark:bg-zinc-700/70 dark:text-zinc-200 dark:hover:bg-zinc-700";

const STOCK_PILL = "inline-flex h-5 items-center rounded-full px-2 text-[11px] font-bold tabular-nums";
const STOCK_TONE = {
    ok: "bg-green-50 text-green-700 dark:bg-green-400/15 dark:text-green-300",
    low: "bg-amber-50 text-amber-700 dark:bg-amber-400/15 dark:text-amber-200",
    out: "bg-red-50 text-red-700 dark:bg-red-400/15 dark:text-red-300",
    quiet: "bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300",
} as const;

/** What is free to sell, in a colour that says it before the number is read. */
function StockLeft({ product }: { product: Product }) {
    const { label, tone, openBox } = useStockLeft()(product);
    return (
        <>
            <span data-testid="picker-stock" className={cn(STOCK_PILL, STOCK_TONE[tone])}>{label}</span>
            {openBox && <span data-testid="picker-open-box" className={cn(STOCK_PILL, openBox.over ? STOCK_TONE.out : STOCK_TONE.quiet)}>{openBox.label}</span>}
        </>
    );
}
