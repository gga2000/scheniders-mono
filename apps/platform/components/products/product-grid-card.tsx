"use client";

import { useLineAmount } from "@/hooks/use-line-amount";
import React, { useState } from "react";
import { Product, getAvailableStock, getStockStatus } from "@/lib/supabase";
import { formatCount, formatIQD, maskIQD } from "@/lib/utils";
import { useFinancialVisibility } from "@/components/providers/financial-visibility-provider";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import { usePermission } from "@/hooks/use-permission";
import { PERMISSIONS } from "@/lib/permissions";
import { useLongPress } from "@/hooks/use-long-press";
import {
    Package,
    CheckSquare,
    Square,
    Eye,
    EyeOff,
    ShoppingCart,
    Banknote,
    Tag,
    GripVertical,
    ChevronDown,
} from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { IncomingNote } from "./stock/incoming-note";
import { StockIndicator } from "./stock-indicator";
import { StockQuickAdjust } from "./stock-quick-adjust";
import { PriceQuickEdit } from "./price-quick-edit";
import { QuickActionsMenu } from "./quick-actions-menu";
import { ProductScoreBreakdown } from "./product-score-breakdown";
import { ProductStateChip } from "./product-state-chip";
import { FillerBadge } from "./filler-badge";
import { BatchBadge } from "./batch-tracking/batch-badge";
import { CardCategoryPicker } from "./products-parts";
import { productWriteErrorKey } from "@/lib/product-write-error";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@scheniders/ui/popover";
import { useCategoriesQuery } from "@/hooks/use-categories-query";
import { useUpdateProductMutation } from "@/hooks/use-products-query";
import { useCardFacts } from "@/hooks/use-card-facts";
import { GRID_PHOTO } from "@/lib/products/grid-photo";
import { readProductState } from "@/lib/products/product-state";
import { onOwnPage } from "@/lib/products/sheet-model";
import { computeDailySalesRate } from "@/lib/utils/product-scoring";
import { Tooltip } from "@/components/ui/tooltip";
import { ProductThumb } from "@/components/products/product-thumb";
import { CardFigure } from "@/components/products/card-figure";

interface ProductGridCardProps {
    product: Product;
    categoryName?: string;
    isSelected: boolean;
    onToggleSelection: (id: string, event?: React.MouseEvent) => void;
    onViewDetails: (product: Product) => void;
    onEdit: (product: Product) => void;
    onArchive: (id: string) => void;
    onRestore: (id: string) => void;
    onDuplicate?: (product: Product) => void;
    onDelete?: (product: Product) => void;
    onVisibilityToggle: (product: Product) => void;
    dragListeners?: React.HTMLAttributes<HTMLButtonElement>;
    isDragging?: boolean;
}

export const ProductGridCard = React.memo(function ProductGridCard({
    product,
    categoryName,
    isSelected,
    onToggleSelection,
    onViewDetails,
    onEdit,
    onArchive,
    onRestore,
    onDuplicate,
    onDelete,
    onVisibilityToggle,
    dragListeners,
    isDragging,
}: ProductGridCardProps) {
    const { t } = useLanguage();
    const amount = useLineAmount();
    const { revealed: showFinancials } = useFinancialVisibility();
    const { can } = usePermission();
    // Editing is for products.edit; everyone else sees the product, not the buttons.
    const canEdit = can(PERMISSIONS.EDIT_PRODUCTS);
    // Cost and margin are for admins only (products.manage).
    const canSeeCost = can(PERMISSIONS.MANAGE_PRODUCTS);
    const stockStatus = getStockStatus(product);
    const availableStock = getAvailableStock(product);
    const threshold = product.low_stock_threshold || 5;
    const stockRatio = Math.min(availableStock / threshold, 2);
    const hasReserved = (product.reserved_quantity || 0) > 0;
    const dailyRate = computeDailySalesRate(product.times_sold_30d || 0);
    const { score, states } = readProductState(product, { canSeeCost });
    const [topState, ...otherStates] = states;
    // Kilos, and sizes with prices of their own, are priced on its page.
    const priceHere = canEdit && !product.is_archived && !onOwnPage(product, "price");
    const oneByOne = !product.sell_unit && onOwnPage(product, "price");
    const { shows } = useCardFacts();
    const [menuOpen, setMenuOpen] = useState(false);
    const [stockAdjustOpen, setStockAdjustOpen] = useState(false);
    const [priceEditOpen, setPriceEditOpen] = useState(false);
    const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
    const { data: allCategories = [] } = useCategoriesQuery();
    const updateProductMutation = useUpdateProductMutation();
    const longPress = useLongPress(() => setMenuOpen(true), { threshold: 500 });

    return (
        <div
            onPointerDown={longPress.onPointerDown}
            onPointerUp={longPress.onPointerUp}
            onPointerLeave={longPress.onPointerLeave}
            onPointerCancel={longPress.onPointerCancel}
            onContextMenu={(e) => {
                e.preventDefault();
                setMenuOpen(true);
            }}
            className={cn(
                "bg-[var(--card-bg)] rounded-[20px] shadow-[var(--card-shadow)] overflow-hidden hover:shadow-[var(--card-shadow-hover)] transition-all group relative select-none",
                isSelected && "ring-2 ring-[var(--foreground)]",
                isDragging && "opacity-50"
            )}
        >
            {/* Selection Checkbox — always visible */}
            <button
                onClick={(e) => {
                    e.stopPropagation();
                    onToggleSelection(product.id, e);
                }}
                className="absolute top-3 left-3 z-10 p-1.5 bg-[var(--card-bg)]/90 backdrop-blur-sm border border-[var(--card-border)] rounded-lg hover:bg-[var(--card-bg)] transition-colors before:absolute before:-inset-2 before:content-['']"
                aria-label={t(isSelected ? "products.selection.deselectOne" : "products.selection.selectOne", { name: product.name })}
            >
                {isSelected ? (
                    <CheckSquare className="w-4 h-4 text-[var(--foreground)]" />
                ) : (
                    <Square className="w-4 h-4 text-muted" />
                )}
            </button>

            {/* Drag Handle */}
            <button
                {...dragListeners}
                className={cn(
                    "absolute top-3 left-12 z-10 p-1.5 rounded-lg transition-all",
                    dragListeners
                        ? "opacity-0 group-hover:opacity-60 hover:!opacity-100 bg-white/80 dark:bg-black/60 backdrop-blur-sm cursor-grab"
                        : "hidden"
                )}
            >
                <GripVertical className="w-4 h-4 text-[var(--foreground)]" />
            </button>

            {/* Quick Actions: on a solid chip, so it reads on any photo */}
            <div className="absolute top-1 right-1 z-10">
                <QuickActionsMenu
                    product={product}
                    onEdit={() => onEdit(product)}
                    onArchive={() => onArchive(product.id)}
                    onRestore={() => onRestore(product.id)}
                    onViewDetails={() => onViewDetails(product)}
                    onDuplicate={onDuplicate ? () => onDuplicate(product) : undefined}
                    onDelete={onDelete ? () => onDelete(product) : undefined}
                    onChangePrice={priceHere ? () => setPriceEditOpen(true) : undefined}
                    // A product sold in sizes changes stock size by size, on its page.
                    onAdjustStock={product.stock_by_size ? undefined : () => setStockAdjustOpen(true)}
                    open={menuOpen}
                    onOpenChange={setMenuOpen}
                    onPhoto
                />
            </div>

            {/* Product Image */}
            <div
                onClick={() => onViewDetails(product)}
                className="aspect-square bg-gradient-to-br from-[var(--background)] to-[var(--card-border)] flex items-center justify-center relative cursor-pointer"
            >
                {product.image_url ? (
                    <ProductThumb src={product.image_url} alt={product.name} sizes={GRID_PHOTO.sizes} />
                ) : (
                    <Package className="w-12 h-12 text-muted" />
                )}
                {/* What the product needs, in a word; a healthy product shows nothing */}
                {topState && (
                    <div className="absolute bottom-2 left-2 rounded-lg bg-white/95 p-0.5 shadow-sm dark:bg-neutral-900/90" onClick={(e) => e.stopPropagation()}>
                        <Tooltip
                            content={<ProductScoreBreakdown score={score} />}
                            side="top"
                            align="start"
                            contentClassName="bg-[var(--card-bg)] border border-[var(--card-border)] shadow-lg rounded-xl p-3"
                        >
                            <span className="flex">
                                <ProductStateChip state={topState} />
                            </span>
                        </Tooltip>
                    </div>
                )}

                {/* Visibility toggle — image overlay bottom-right */}
                <button
                    onClick={(e) => {
                        e.stopPropagation();
                        onVisibilityToggle(product);
                    }}
                    className={cn(
                        "absolute bottom-2 right-2 p-1.5 rounded-xl backdrop-blur-md border shadow-lg ring-1 ring-black/5 transition-colors before:absolute before:-inset-2 before:content-['']",
                        product.is_visible
                            ? "bg-[var(--card-bg)]/90 border-[var(--card-border)] text-foreground hover:bg-[var(--card-bg)]"
                            : "bg-black/65 border-white/20 text-white hover:bg-black/80"
                    )}
                    title={product.is_visible ? t("products.visibleInStore") : t("products.hiddenInStore")}
                    disabled={!canEdit}
                >
                    {product.is_visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                </button>
            </div>

            {/* Product Info */}
            <div className="p-3 space-y-2">
                {/* Name on its own (two lines), then price · margin. Sharing one row
                    with the price cut names to about ten characters. */}
                <div className="space-y-1.5">
                    <h3 dir="auto" onClick={() => onViewDetails(product)} className="cursor-pointer text-[15px] font-semibold text-foreground leading-snug line-clamp-2 min-h-[2.5em] text-start">
                        <bdi>{product.name}</bdi>
                        <FillerBadge isFiller={product.is_filler} className="align-middle mr-1.5" />
                        {/* A draft is not on the store even when its eye says visible. */}
                        {product.status === "draft" && (
                            <span className="align-middle ms-1.5 inline-flex px-1.5 py-0.5 rounded-md text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                                {t("products.ed.status.draft")}
                            </span>
                        )}
                    </h3>
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-col items-start">
                            <Popover open={priceEditOpen} onOpenChange={setPriceEditOpen}>
                                <PopoverTrigger asChild>
                                    <button
                                        type="button"
                                        onClick={(e) => e.stopPropagation()}
                                        onPointerDown={(e) => e.stopPropagation()}
                                        onPointerUp={(e) => e.stopPropagation()}
                                        disabled={!priceHere}
                                        title={oneByOne ? t("products.priceEdit.bySize") : priceHere ? t("products.actions.changePrice") : undefined}
                                        className="-mx-1 px-1 rounded-md text-base font-bold text-foreground whitespace-nowrap leading-tight tabular-nums enabled:hover:bg-[var(--background)] enabled:cursor-text disabled:cursor-default"
                                    >
                                        {amount.productPrice(product)}
                                    </button>
                                </PopoverTrigger>
                                <PopoverContent
                                    onOpenAutoFocus={(e) => e.preventDefault()}
                                    align="start"
                                    sideOffset={8}
                                    collisionPadding={16}
                                    className="w-auto p-0 border-0 bg-transparent shadow-none z-[9999]"
                                    onPointerDown={(e) => e.stopPropagation()}
                                    onClick={(e) => e.stopPropagation()}
                                >
                                    <PriceQuickEdit
                                        product={product}
                                        cost={canSeeCost ? product.cost : undefined}
                                        onClose={() => setPriceEditOpen(false)}
                                    />
                                </PopoverContent>
                            </Popover>
                            {/* The storefront sells at its own price when one is set. */}
                            {product.website_price != null && product.website_price !== product.price && (
                                <p className="text-[11px] text-muted whitespace-nowrap tabular-nums">
                                    {t("products.ed.storePrice", { price: formatIQD(product.website_price) })}
                                </p>
                            )}
                        </div>
                        {shows("margin") && !!product.cost && product.cost > 0 && product.price > 0 && (
                            <span
                                className={cn(
                                    "text-[11px] font-semibold px-2 py-0.5 rounded-md",
                                    ((product.price - product.cost) / product.price) * 100 >= 40
                                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                        : ((product.price - product.cost) / product.price) * 100 >= 20
                                            ? "bg-amber-500/10 text-amber-700 dark:text-amber-300"
                                            : "bg-rose-500/10 text-rose-700 dark:text-rose-300"
                                )}
                                title={t("products.marginLabel")}
                            >
                                {(((product.price - product.cost) / product.price) * 100).toFixed(0)}%
                            </span>
                        )}
                    </div>
                </div>

                {/* Category chip · stock indicator · reserved — side by side */}
                <div className="flex items-center gap-1.5 flex-wrap">
                    {/* Category chip — inline picker */}
                    {shows("category") && (
                    <Popover open={categoryPickerOpen} onOpenChange={setCategoryPickerOpen}>
                    <PopoverTrigger asChild>
                    <button
                        type="button"
                        onClick={(e) => e.stopPropagation()}
                        onPointerDown={(e) => e.stopPropagation()}
                        onPointerUp={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-[var(--background)] border border-[var(--card-border)] rounded-md w-fit hover:bg-[var(--card-border)] cursor-pointer transition-colors group/catchip"
                        disabled={!canEdit}
                        aria-haspopup="listbox"
                        aria-expanded={categoryPickerOpen}
                    >
                        <Tag className="w-3 h-3 text-muted-foreground" />
                        <span
                            dir="auto"
                            className={cn(
                                "text-[11px] font-medium truncate max-w-[140px]",
                                categoryName
                                    ? "text-foreground"
                                    : "text-muted"
                            )}
                        >
                            {categoryName ?? t("products.category.uncategorized")}
                        </span>
                        <ChevronDown className="w-3 h-3 text-muted-foreground opacity-0 group-hover/catchip:opacity-100 transition-opacity" />
                    </button>
                    </PopoverTrigger>
                    <PopoverContent
                        align="start"
                        sideOffset={4}
                        collisionPadding={16}
                        className="w-[260px] max-w-[90vw] p-0 border-0 bg-transparent shadow-none z-[9999]"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                    >
                                <CardCategoryPicker
                                    variant="anchored"
                                    open={categoryPickerOpen}
                                    onOpenChange={setCategoryPickerOpen}
                                    value={product.category_id ?? null}
                                    onChange={(newId) => {
                                        if (newId === (product.category_id ?? null)) {
                                            setCategoryPickerOpen(false);
                                            return;
                                        }
                                        const targetName =
                                            newId
                                                ? allCategories.find((c) => c.id === newId)?.name ?? ""
                                                : t("products.category.uncategorized");
                                        updateProductMutation.mutate(
                                            { id: product.id, data: { category_id: newId } },
                                            {
                                                onSuccess: () => {
                                                    toast.success(
                                                        t("products.bulkCategory.success", {
                                                            count: 1,
                                                            targetName,
                                                        })
                                                    );
                                                },
                                                onError: (err) => toast.error(t(productWriteErrorKey(err))),
                                            }
                                        );
                                        setCategoryPickerOpen(false);
                                    }}
                                />
                    </PopoverContent>
                    </Popover>
                    )}

                    {/* Stock indicator */}
                    <Popover open={stockAdjustOpen} onOpenChange={setStockAdjustOpen}>
                    {shows("stock") ? (
                    <PopoverTrigger asChild>
                    <button
                        type="button"
                        onClick={(e) => e.stopPropagation()}
                        onPointerDown={(e) => e.stopPropagation()}
                        onPointerUp={(e) => e.stopPropagation()}
                        className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pastel-yellow)] disabled:cursor-default"
                        // A product sold in sizes changes stock size by size: on its page or in the stock count.
                        disabled={!canEdit || product.stock_by_size || !!product.sell_unit}
                        title={product.stock_by_size ? t("products.stock.bySizeHint") : undefined}
                    >
                        {/* Said before the state and the number the button shows, which are the rest of its name. */}
                        <span className="sr-only">{t("products.stockAdjust.title")}</span>
                        <StockIndicator
                            status={stockStatus}
                            quantity={availableStock}
                                    formatQuantity={(n) => amount.productCount(product, n)}
                            threshold={threshold}
                            reserved={product.reserved_quantity || 0}
                            dailySalesRate={dailyRate}
                            size="sm"
                        />
                    </button>
                    </PopoverTrigger>
                    ) : (
                        // The card's menu still opens the stock box when the count is off the card.
                        <PopoverAnchor className="h-0 w-0" />
                    )}
                    <PopoverContent
                        align="start"
                        sideOffset={8}
                        collisionPadding={16}
                        className="w-[320px] max-w-[90vw] p-0 border-0 bg-transparent shadow-none z-[9999]"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <StockQuickAdjust
                            productId={product.id}
                            productName={product.name}
                            currentStock={product.stock_quantity}
                            reserved={product.reserved_quantity || 0}
                            onClose={() => setStockAdjustOpen(false)}
                        />
                    </PopoverContent>
                    </Popover>

                    {shows("stock") && <IncomingNote product={product} />}
                    {shows("reserved") && hasReserved && (
                        <span
                            className="text-[11px] bg-[var(--background)] border border-[var(--card-border)] text-[var(--foreground-muted)] px-1.5 py-0.5 rounded-md font-medium tabular-nums"
                            title={t("products.stock.reservedStock")}
                        >
                            <bdi>{t("products.stock.reservedCount", { count: product.reserved_quantity || 0 })}</bdi>
                        </span>
                    )}
                </div>

                {/* Stock Progress Bar */}
                {shows("stock") && (
                <div>
                    {/* Mini stock progress bar */}
                    <div className="h-1.5 w-full bg-[var(--background)] rounded-full overflow-hidden relative">
                        {availableStock <= 0 ? (
                            <div
                                className="h-full w-full rounded-full"
                                style={{
                                    backgroundImage:
                                        "repeating-linear-gradient(45deg, rgba(244,63,94,0.85) 0 6px, rgba(225,29,72,0.85) 6px 12px)",
                                }}
                                title={t("products.status.outOfStock")}
                            />
                        ) : (
                            <div
                                className={cn(
                                    "h-full rounded-full transition-all",
                                    stockRatio > 1
                                        ? "bg-blue-400"
                                        : stockRatio > 0.5
                                            ? "bg-green-400"
                                            : stockRatio > 0.25
                                                ? "bg-amber-400"
                                                : "bg-red-400"
                                )}
                                style={{ width: `${Math.min(stockRatio * 50, 100)}%` }}
                            />
                        )}
                    </div>
                </div>
                )}

                {/* Nearest batch expiry */}
                <div className="flex items-center gap-1 flex-wrap">
                    <BatchBadge productId={product.id} size="sm" />
                </div>

                {otherStates.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                        {otherStates.map((state) => (
                            <ProductStateChip key={state.key} state={state} />
                        ))}
                    </div>
                )}

                {/* Sales & Revenue */}
                {(shows("sold") || shows("revenue")) && (
                    <div className="flex gap-1.5 border-t border-[var(--card-border)] pt-1.5">
                        {shows("sold") && (
                            <CardFigure icon={ShoppingCart} label={t("products.sold")} value={formatCount(product.times_sold || 0)} />
                        )}
                        {shows("revenue") && (
                            <CardFigure icon={Banknote} label={t("products.revenue")} value={maskIQD(product.total_revenue || 0, showFinancials)} />
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}, (prev, next) => {
    // Custom equality check — only re-render when these change
    return (
        prev.product.id === next.product.id &&
        prev.product.name === next.product.name &&
        prev.product.price === next.product.price &&
        // Duplicate copies the product as it is held here, so any saved change counts.
        prev.product.updated_at === next.product.updated_at &&
        prev.product.website_price === next.product.website_price &&
        prev.product.status === next.product.status &&
        prev.product.cost === next.product.cost &&
        prev.product.stock_quantity === next.product.stock_quantity &&
        prev.product.reserved_quantity === next.product.reserved_quantity &&
        prev.product.image_url === next.product.image_url &&
        prev.product.is_visible === next.product.is_visible &&
        prev.product.is_archived === next.product.is_archived &&
        prev.product.times_sold === next.product.times_sold &&
        prev.product.times_sold_30d === next.product.times_sold_30d &&
        prev.product.variants === next.product.variants &&
        prev.product.total_revenue === next.product.total_revenue &&
        prev.product.category_id === next.product.category_id &&
        prev.product.low_stock_threshold === next.product.low_stock_threshold &&
        prev.isSelected === next.isSelected &&
        prev.categoryName === next.categoryName &&
        prev.isDragging === next.isDragging
    );
});
