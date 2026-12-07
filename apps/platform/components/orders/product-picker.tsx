"use client";

import { useState, useMemo } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Package, Search, X, Check, Plus, Minus, ChevronDown, ChevronLeft, Layers } from "lucide-react";
import { cn, formatIQD } from "@/lib/utils";
import { useProductsCrud } from "@/hooks/use-products-crud";
import type { Product } from "@/lib/supabase";
import type { ProductVariant } from "@/types/product";
import type { PickedOrderLine } from "@/types/order";
import { useLanguage } from "@/hooks/use-language";
import { useRecentOrderLines } from "@/hooks/use-recent-order-lines";
import { foldUnitsSold, sortByRecentSales } from "@/lib/product-recent-sales";
import { pickedLine, sellableVariants } from "@/lib/orders/order-catalogue";

interface ProductPickerProps {
    open: boolean;
    onClose: () => void;
    onSelect: (line: PickedOrderLine) => void;
    /**
     * "list" (the default) is the narrow list. "grid" is the wide picker of the
     * order window: cards with large photos, so a piece is known by its look,
     * and tabs for the best sellers, the whole catalogue and open boxes.
     */
    layout?: "list" | "grid";
}

type PickerTab = "top" | "all" | "open";
const PICKER_TABS: readonly PickerTab[] = ["top", "all", "open"];

const GRID_CARD = "flex flex-col gap-2 rounded-2xl border border-[var(--card-border)] bg-white p-2.5 text-start transition-colors";
const GRID_CARD_ON = "border-green-600 shadow-[inset_0_0_0_1px_#16a34a]";

interface SelectedLine {
    product: Product;
    /** The size or colour, for a product sold by variant. */
    variant: ProductVariant | null;
    quantity: number;
    isOpenBox: boolean;
}

const lineKey = (productId: string, variantId?: string | null) => (variantId ? `${productId}:${variantId}` : productId);

export function ProductPicker({ open, onClose, onSelect, layout = "list" }: ProductPickerProps) {
    const { products, loading } = useProductsCrud();
    const { data: recentLines } = useRecentOrderLines(open);
    const [search, setSearch] = useState("");
    const [selectedLines, setSelectedLines] = useState<Map<string, SelectedLine>>(new Map());
    /** Products sold in sizes whose size chips are showing. */
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const { t } = useLanguage();

    const [fillerOpen, setFillerOpen] = useState(false);
    const [tab, setTab] = useState<PickerTab>("top");
    const isGrid = layout === "grid";

    // Only show active (non-archived) products that are not supplies, split by
    // whether the shop actually keeps them in stock. Filler is catalogue depth —
    // orderable, but staff should reach real stock first, so it gets tucked
    // behind a collapsed group rather than padding out the everyday list.
    // Both lists lead with the last 30 days' top sellers (units sold), then the rest
    // in catalogue order. Until the sales load, the catalogue order shows as before.
    const { mainProducts, fillerProducts } = useMemo(() => {
        const active = products.filter(p => !p.is_archived && !p.is_supply);
        const sellable = recentLines ? sortByRecentSales(active, foldUnitsSold(recentLines, active)) : active;
        const searchLower = search.trim().toLowerCase();
        const matched = searchLower
            ? sellable.filter(p => p.name.toLowerCase().includes(searchLower))
            : sellable;
        return {
            mainProducts: matched.filter(p => !p.is_filler),
            fillerProducts: matched.filter(p => p.is_filler),
        };
    }, [products, search, recentLines]);

    const totalShown = mainProducts.length + fillerProducts.length;
    const pickedProductIds = useMemo(
        () => new Set(Array.from(selectedLines.values(), (line) => line.product.id)),
        [selectedLines],
    );
    const selectedFillerCount = fillerProducts.reduce(
        (n, p) => n + (pickedProductIds.has(p.id) ? 1 : 0), 0
    );
    // Derived, not stored: searching a real product name and being told there
    // is nothing — with the answer one collapsed click away — is the failure
    // this guards against.
    const fillerExpanded = fillerOpen || (search.trim().length > 0 && mainProducts.length === 0);

    /** A plain product toggles in or out; one sold in sizes shows or hides its sizes. */
    const toggleProduct = (product: Product) => {
        if (sellableVariants(product).length > 0) {
            setExpanded(prev => {
                const next = new Set(prev);
                if (next.has(product.id)) next.delete(product.id);
                else next.add(product.id);
                return next;
            });
            return;
        }
        setSelectedLines(prev => {
            const newMap = new Map(prev);
            if (newMap.has(product.id)) {
                newMap.delete(product.id);
            } else {
                newMap.set(product.id, { product, variant: null, quantity: 1, isOpenBox: false });
            }
            return newMap;
        });
    };

    const toggleVariant = (product: Product, variant: ProductVariant) => {
        const key = lineKey(product.id, variant.id);
        setSelectedLines(prev => {
            const newMap = new Map(prev);
            if (newMap.has(key)) newMap.delete(key);
            else newMap.set(key, { product, variant, quantity: 1, isOpenBox: false });
            return newMap;
        });
    };

    const setOpenBox = (key: string, isOpenBox: boolean) => {
        setSelectedLines(prev => {
            const newMap = new Map(prev);
            const item = newMap.get(key);
            if (item) newMap.set(key, { ...item, isOpenBox });
            return newMap;
        });
    };

    const updateQuantity = (key: string, delta: number) => {
        setSelectedLines(prev => {
            const newMap = new Map(prev);
            const item = newMap.get(key);
            if (item) {
                const newQty = Math.max(1, item.quantity + delta);
                newMap.set(key, { ...item, quantity: newQty });
            }
            return newMap;
        });
    };

    const removeLine = (key: string) => {
        setSelectedLines(prev => {
            const newMap = new Map(prev);
            newMap.delete(key);
            return newMap;
        });
    };

    const handleConfirm = () => {
        selectedLines.forEach(({ product, variant, quantity, isOpenBox }) => {
            onSelect(pickedLine(product, variant, quantity, isOpenBox));
        });
        handleClose();
    };

    const handleClose = () => {
        setSearch("");
        setSelectedLines(new Map());
        setExpanded(new Set());
        setTab("top");
        onClose();
    };

    /** Quantity stepper and remove button of one picked line. */
    const lineControls = (key: string, quantity: number) => (
        <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center bg-white border border-[var(--card-border)] rounded-lg overflow-hidden">
                <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); updateQuantity(key, -1); }}
                    className="w-8 h-8 flex items-center justify-center text-gray-500 hover:bg-gray-100 transition-colors"
                >
                    <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-8 text-center text-sm font-bold">{quantity}</span>
                <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); updateQuantity(key, 1); }}
                    className="w-8 h-8 flex items-center justify-center text-gray-500 hover:bg-gray-100 transition-colors"
                >
                    <Plus className="w-3.5 h-3.5" />
                </button>
            </div>
            <button
                type="button"
                onClick={(e) => { e.stopPropagation(); removeLine(key); }}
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
            .map((variant) => ({ variant, key: lineKey(product.id, variant.id) }))
            .filter(({ key }) => selectedLines.has(key));
        return (
            <div
                key={product.id}
                className={cn(
                    "rounded-xl transition-all",
                    picked.length > 0 ? "bg-[var(--pastel-green-light)] ring-1 ring-green-300" : isOpen ? "bg-[var(--background)]" : "",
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
                        <span className="block font-semibold text-sm text-foreground truncate">{product.name}</span>
                        <span className="block text-[11px] text-muted">
                            {isOpen ? t("orders.productPicker.pickVariant") : t("orders.productPicker.variantCount", { count: String(variants.length) })}
                        </span>
                    </span>
                    {isOpen
                        ? <ChevronDown className="w-4 h-4 text-muted shrink-0" />
                        : <ChevronLeft className="w-4 h-4 text-muted shrink-0" />}
                </button>
                {isOpen && (
                    <div className="flex flex-wrap gap-1.5 px-2.5 pb-2.5" dir="auto">
                        {variants.map((variant) => {
                            const key = lineKey(product.id, variant.id);
                            const left = (variant.stock_quantity ?? 0) - (variant.reserved_quantity ?? 0);
                            const isPicked = selectedLines.has(key);
                            return (
                                <button
                                    key={variant.id}
                                    type="button"
                                    onClick={() => toggleVariant(product, variant)}
                                    aria-pressed={isPicked}
                                    className={cn(
                                        "flex flex-col items-start rounded-lg border px-2.5 py-1.5 text-start transition-colors",
                                        isPicked
                                            ? "border-green-600 bg-green-600 text-white"
                                            : left > 0
                                              ? "border-[var(--card-border)] bg-white hover:border-green-400"
                                              : "border-dashed border-gray-300 bg-white text-gray-400 hover:border-gray-400",
                                    )}
                                >
                                    <span className="text-sm font-semibold leading-tight">{variant.name}</span>
                                    <span className={cn("text-[11px] tabular-nums leading-tight", isPicked ? "text-white/85" : left > 0 ? "text-gray-500" : "")}>
                                        {formatIQD(variant.price ?? product.price)}
                                        {" · "}
                                        {left > 0 ? t("orders.productPicker.variantLeft", { count: String(left) }) : t("orders.productPicker.variantSoldOut")}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                )}
                {picked.map(({ variant, key }) => {
                    const line = selectedLines.get(key);
                    if (!line) return null;
                    return (
                        <div key={key} className="flex items-center gap-3 px-2.5 pb-2.5" data-testid="picker-variant-line">
                            <span className="flex-1 min-w-0 text-sm font-medium text-foreground truncate">{variant.name}</span>
                            {lineControls(key, line.quantity)}
                        </div>
                    );
                })}
            </div>
        );
    };

    // One renderer for both lists — main stock and filler rows are identical;
    // only where they sit differs.
    const renderRow = (product: Product) => {
        const variants = sellableVariants(product);
        if (variants.length > 0) return renderVariantRow(product, variants);
        const isSelected = selectedLines.has(product.id);
        const selectedData = selectedLines.get(product.id);

        return (
            <div
                key={product.id}
                className={cn(
                    "flex items-center gap-3 p-2.5 rounded-xl transition-all cursor-pointer",
                    isSelected
                        ? "bg-[var(--pastel-green-light)] ring-1 ring-green-300"
                        : "hover:bg-[var(--background)]"
                )}
                onClick={() => !isSelected && toggleProduct(product)}
            >
                <ProductThumb product={product} />

                {/* Product Info */}
                <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm text-foreground truncate">{product.name}</p>
                    <div className="flex flex-wrap items-baseline gap-x-2">
                        <p className="text-sm font-mono text-green-700 font-bold">{formatIQD(product.price)}</p>
                        {!product.is_filler && <StockLeft product={product} />}
                    </div>
                    {isSelected && selectedData && (
                        <div className="flex items-center gap-1 mt-1.5" onClick={(e) => e.stopPropagation()}>
                            <button
                                type="button"
                                onClick={() => setOpenBox(product.id, false)}
                                className={cn(
                                    "px-2 py-0.5 rounded-full text-[11px] font-semibold transition-all",
                                    !selectedData.isOpenBox
                                        ? "bg-green-600 text-white"
                                        : "bg-gray-100 text-gray-500 hover:bg-gray-200"
                                )}
                            >
                                جديد
                            </button>
                            <button
                                type="button"
                                onClick={() => setOpenBox(product.id, true)}
                                className={cn(
                                    "px-2 py-0.5 rounded-full text-[11px] font-semibold transition-all",
                                    selectedData.isOpenBox
                                        ? "bg-amber-500 text-white"
                                        : "bg-gray-100 text-gray-500 hover:bg-gray-200"
                                )}
                            >
                                علبة مفتوحة{product.open_box_quantity > 0 ? ` (${product.open_box_quantity})` : ""}
                            </button>
                        </div>
                    )}
                </div>

                {/* Quantity Controls or Checkbox */}
                {isSelected && selectedData ? (
                    lineControls(product.id, selectedData.quantity)
                ) : (
                    <button
                        onClick={(e) => { e.stopPropagation(); toggleProduct(product); }}
                        className="w-8 h-8 rounded-lg bg-green-100 text-green-700 hover:bg-green-200 flex items-center justify-center transition-colors shrink-0"
                    >
                        <Plus className="w-4 h-4" />
                    </button>
                )}
            </div>
        );
    };

    // The wide picker. A search looks through everything; otherwise the tab
    // decides: the everyday stock by sales, the whole catalogue (the filler
    // included), or only what has an open box on the shelf.
    const everything = [...mainProducts, ...fillerProducts];
    const gridProducts = search.trim() !== "" || (tab === "top" && mainProducts.length === 0) ? everything
        : tab === "top" ? mainProducts
            : tab === "all" ? everything
                : everything.filter((p) => (p.open_box_quantity ?? 0) > 0);

    /** One product of the wide picker: its photo large, price, what is left, and the count once picked. */
    const renderCard = (product: Product) => {
        const variants = sellableVariants(product);
        if (variants.length > 0) {
            const hasPicked = variants.some((variant) => selectedLines.has(lineKey(product.id, variant.id)));
            // Sizes need room: an opened or picked product takes the whole row.
            if (expanded.has(product.id) || hasPicked) {
                return <div key={product.id} className="col-span-full">{renderVariantRow(product, variants)}</div>;
            }
            return (
                <button key={product.id} type="button" onClick={() => toggleProduct(product)} aria-expanded={false} className={cn(GRID_CARD, "hover:border-green-400")} data-testid="picker-card">
                    <ProductPhoto product={product} />
                    <span dir="auto" className="line-clamp-2 min-h-[2.5rem] w-full text-left text-sm font-bold leading-5 text-foreground">{product.name}</span>
                    <span className="flex items-center justify-between gap-2 text-xs text-muted">
                        {t("orders.productPicker.variantCount", { count: String(variants.length) })}
                        <ChevronDown className="h-4 w-4 shrink-0" />
                    </span>
                </button>
            );
        }
        const line = selectedLines.get(product.id);
        return (
            <div key={product.id} className={cn(GRID_CARD, line ? GRID_CARD_ON : "hover:border-green-400")} data-testid="picker-card" data-picked={line ? "" : undefined}>
                <button
                    type="button"
                    onClick={() => {
                        toggleProduct(product);
                        // From the open-box tab, the piece picked is the open one.
                        if (tab === "open" && !line) setOpenBox(product.id, true);
                    }}
                    aria-pressed={Boolean(line)}
                    className="flex flex-col gap-2 text-start"
                >
                    <ProductPhoto product={product} />
                    {/* dir="auto": a long Arabic name is cut at its end, not at its first letters. */}
                    <span dir="auto" className="line-clamp-2 min-h-[2.5rem] w-full text-left text-sm font-bold leading-5 text-foreground">{product.name}</span>
                </button>
                <div className="flex items-end justify-between gap-2">
                    <div className="min-w-0">
                        <p className="text-sm font-bold tabular-nums text-foreground">{formatIQD(product.price)}</p>
                        {!product.is_filler && <StockLeft product={product} />}
                    </div>
                    {line ? (
                        <div className="flex h-8 shrink-0 items-center rounded-[10px] border border-green-600 text-green-700">
                            <button
                                type="button"
                                // At one, taking one off takes the product out.
                                onClick={() => (line.quantity > 1 ? updateQuantity(product.id, -1) : removeLine(product.id))}
                                className="flex h-full w-8 items-center justify-center rounded-l-[9px] hover:bg-green-50"
                                aria-label={t("orderWindow.items.less")}
                            >
                                <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="w-6 text-center text-sm font-bold tabular-nums">{line.quantity}</span>
                            <button
                                type="button"
                                onClick={() => updateQuantity(product.id, 1)}
                                className="flex h-full w-8 items-center justify-center rounded-r-[9px] hover:bg-green-50"
                                aria-label={t("orderWindow.items.more")}
                            >
                                <Plus className="h-3.5 w-3.5" />
                            </button>
                        </div>
                    ) : (
                        <button
                            type="button"
                            onClick={() => {
                                toggleProduct(product);
                                if (tab === "open") setOpenBox(product.id, true);
                            }}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border border-green-300 bg-green-50 text-green-700 transition-colors hover:bg-green-100"
                            aria-label={`${t("orders.productPicker.addOne")}: ${product.name}`}
                        >
                            <Plus className="h-4 w-4" />
                        </button>
                    )}
                </div>
                {line && (
                    <div role="group" className="flex items-center gap-1">
                        <button
                            type="button"
                            aria-pressed={!line.isOpenBox}
                            onClick={() => setOpenBox(product.id, false)}
                            className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold transition-colors", !line.isOpenBox ? "bg-green-600 text-white" : "bg-gray-100 text-gray-500 hover:bg-gray-200")}
                        >
                            {t("orderDetail.newBox")}
                        </button>
                        <button
                            type="button"
                            aria-pressed={line.isOpenBox}
                            onClick={() => setOpenBox(product.id, true)}
                            className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold transition-colors", line.isOpenBox ? "bg-amber-500 text-white" : "bg-gray-100 text-gray-500 hover:bg-gray-200")}
                        >
                            {t("orderDetail.openBox")}{product.open_box_quantity > 0 ? ` (${product.open_box_quantity})` : ""}
                        </button>
                    </div>
                )}
            </div>
        );
    };

    const totalSelected = selectedLines.size;
    const totalValue = Array.from(selectedLines.values()).reduce(
        (sum, { product, variant, quantity }) => sum + ((variant?.price ?? product.price) * quantity), 0
    );

    // A Radix dialog, not a bare body portal: opened over another Radix
    // dialog (order details, the Replace sheet) it joins that dialog's layer
    // stack, so it receives pointer events and focus instead of passing
    // clicks through to the dialog underneath.
    return (
        <DialogPrimitive.Root open={open} onOpenChange={(o) => { if (!o) handleClose(); }}>
            <DialogPrimitive.Portal>
                <DialogPrimitive.Overlay className="fixed inset-0 z-[9999] bg-black/50 data-[state=open]:animate-fade-in" />
                <DialogPrimitive.Content
                    aria-describedby={undefined}
                    data-picker-layout={layout}
                    className={cn(
                        "fixed left-1/2 top-1/2 z-[9999] flex w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-[var(--card-border)] bg-white shadow-2xl data-[state=open]:animate-fade-in",
                        isGrid ? "max-w-[860px]" : "max-w-md",
                    )}
                    style={{ maxHeight: isGrid ? 'min(86vh, 740px)' : 'min(80vh, 600px)' }}
                >
                    {/* Header */}
                    <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--card-border)] bg-[var(--background)] shrink-0">
                        <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-[var(--pastel-green)] flex items-center justify-center">
                                <Package className="w-4 h-4 text-green-700" />
                            </div>
                            <div>
                                <DialogPrimitive.Title className="font-bold text-foreground">{t("orders.productPicker.title")}</DialogPrimitive.Title>
                                <p className="text-xs text-muted">{totalShown} {t("orders.productPicker.product")} • {totalSelected} {t("orders.productPicker.selected")}</p>
                            </div>
                        </div>
                        <button
                            onClick={handleClose}
                            className="w-8 h-8 rounded-lg hover:bg-[var(--card-border)] flex items-center justify-center transition-all"
                        >
                            <X className="w-4 h-4 text-muted" />
                        </button>
                    </div>

                    {/* Search */}
                    <div className="p-3 border-b border-[var(--card-border)] bg-white shrink-0">
                        <div className="relative">
                            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder={t("orders.productPicker.search")}
                                className="w-full h-10 pr-10 pl-4 rounded-xl bg-[var(--background)] border border-[var(--card-border)] text-sm text-right focus:outline-none focus:ring-2 focus:ring-[var(--pastel-green)] focus:border-transparent"
                            />
                        </div>
                    </div>

                    {/* The wide picker's tabs; a search looks through everything, so they rest while one is typed. */}
                    {isGrid && search.trim() === "" && (
                        <div role="tablist" className="flex shrink-0 items-center gap-1.5 bg-white px-4 pt-3">
                            {PICKER_TABS.map((option) => (
                                <button
                                    key={option}
                                    type="button"
                                    role="tab"
                                    aria-selected={tab === option}
                                    onClick={() => setTab(option)}
                                    className={cn(
                                        "h-[30px] rounded-[10px] border px-3 text-xs font-semibold transition-colors",
                                        tab === option ? "border-gray-900 bg-gray-900 text-white" : "border-[var(--card-border)] bg-white text-foreground hover:bg-[var(--background)]",
                                    )}
                                >
                                    {t(`orders.productPicker.tab.${option}`)}
                                </button>
                            ))}
                        </div>
                    )}

                    {/* Product List - Scrollable */}
                    <div className="flex-1 overflow-y-auto overscroll-contain" style={{ minHeight: 0 }}>
                        {loading ? (
                            <div className="flex items-center justify-center py-12">
                                <div className="w-6 h-6 border-2 border-gray-200 border-t-green-500 rounded-full animate-spin" />
                            </div>
                        ) : totalShown === 0 ? (
                            <div className="text-center py-12 text-muted">
                                <Package className="w-10 h-10 mx-auto mb-2 opacity-40" />
                                <p className="text-sm">{t("orders.productPicker.noProducts")}</p>
                            </div>
                        ) : isGrid ? (
                            gridProducts.length === 0 ? (
                                <div className="py-12 text-center text-muted">
                                    <Package className="mx-auto mb-2 h-10 w-10 opacity-40" />
                                    <p className="text-sm">{t("orders.productPicker.noProducts")}</p>
                                </div>
                            ) : (
                                <div className="grid grid-cols-3 gap-3 p-4 lg:grid-cols-4" data-testid="picker-grid">
                                    {gridProducts.map(renderCard)}
                                </div>
                            )
                        ) : (
                            <div className="p-2 space-y-1.5">
                                {mainProducts.map(renderRow)}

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
                                            <div className="mt-1.5 space-y-1.5">
                                                {fillerProducts.map(renderRow)}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Footer */}
                    <div className="flex items-center justify-between p-4 bg-[var(--background)] border-t border-[var(--card-border)] shrink-0">
                        <div>
                            {totalSelected > 0 && (
                                <p className="text-sm">
                                    <span className="text-muted">{totalSelected} {t("orders.productPicker.product")}</span>
                                    <span className="mx-2">•</span>
                                    <span className="font-bold font-mono text-green-700">{formatIQD(totalValue)}</span>
                                </p>
                            )}
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={handleClose}
                                className="px-4 py-2 text-sm font-medium text-muted hover:text-foreground transition-colors"
                            >
                                {t("orders.productPicker.cancel")}
                            </button>
                            <button
                                onClick={handleConfirm}
                                disabled={totalSelected === 0}
                                className={cn(
                                    "flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl transition-all",
                                    totalSelected > 0
                                        ? "bg-[var(--button-success)] text-white hover:bg-[var(--button-success-hover)] shadow-md"
                                        : "bg-gray-200 text-gray-400 cursor-not-allowed"
                                )}
                            >
                                <Check className="w-4 h-4" />
                                {t("orders.productPicker.add", { count: String(totalSelected) })}
                            </button>
                        </div>
                    </div>
                </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
    );
}

/** The large photo of a card in the wide picker; a product without one shows its colour. */
function ProductPhoto({ product }: { product: Product }) {
    return product.image_url ? (
        <img src={product.image_url} alt="" loading="lazy" decoding="async" className="aspect-[4/3] w-full rounded-[11px] object-cover" />
    ) : (
        <span className="flex aspect-[4/3] w-full items-center justify-center rounded-[11px]" style={{ backgroundColor: product.tag_color || '#e5e7eb' }}>
            <Package className="h-8 w-8 text-white/80" />
        </span>
    );
}

function ProductThumb({ product }: { product: Product }) {
    return product.image_url ? (
        <img
            src={product.image_url}
            alt={product.name}
            className="w-12 h-12 rounded-lg object-cover shrink-0"
        />
    ) : (
        <div
            className="w-12 h-12 rounded-lg flex items-center justify-center shrink-0"
            style={{ backgroundColor: product.tag_color || '#e5e7eb' }}
        >
            <Package className="w-5 h-5 text-white/80" />
        </div>
    );
}

/**
 * What is free to sell, so staff see it while adding the item: new = on hand
 * minus confirmed orders; open box = open_box_quantity (already net of
 * confirmed open-box orders). Below zero reads as oversold.
 */
function StockLeft({ product }: { product: Product }) {
    const fresh = (product.stock_quantity ?? 0) - (product.reserved_quantity ?? 0);
    const openBox = product.open_box_quantity ?? 0;
    const tone = (n: number, lowAt: number) =>
        n < 0 ? "text-red-600" : n === 0 ? "text-gray-400" : n <= lowAt ? "text-amber-600" : "text-gray-500";
    return (
        <span className="text-[11px] font-medium tabular-nums">
            <span className={tone(fresh, product.low_stock_threshold ?? 5)}>
                جديد {fresh < 0 ? `${Math.abs(fresh)} زيادة` : `${fresh} متبقي`}
            </span>
            {openBox !== 0 && (
                <span className={tone(openBox, 1)}>
                    {" · "}مفتوحة {openBox < 0 ? `${Math.abs(openBox)} زيادة` : openBox}
                </span>
            )}
        </span>
    );
}
