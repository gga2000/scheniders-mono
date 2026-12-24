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
import {
    Package,
    CheckSquare,
    Square,
    Eye,
    EyeOff,
    Tag,
    GripVertical,
    ChevronDown,
} from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { productWriteErrorKey } from "@/lib/product-write-error";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui/popover";
import { StockIndicator } from "./stock-indicator";
import { QuickActionsMenu } from "./quick-actions-menu";
import { PriceQuickEdit } from "./price-quick-edit";
import { StockQuickAdjust } from "./stock-quick-adjust";
import { HealthScoreBadge } from "./health-score-badge";
import { FillerBadge } from "./filler-badge";
import { CategoryCombobox } from "./category-combobox";
import { useCategoriesQuery } from "@/hooks/use-categories-query";
import { useUpdateProductMutation } from "@/hooks/use-products-query";
import { calculateProductScore, computeDailySalesRate, type ProductScoreInput } from "@/lib/utils/product-scoring";
import { ProductThumb } from "@/components/products/product-thumb";

interface ProductListRowProps {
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

export const ProductListRow = React.memo(function ProductListRow({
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
}: ProductListRowProps) {
    const { t } = useLanguage();
    const amount = useLineAmount();
    const { revealed: showFinancials } = useFinancialVisibility();
    const { can } = usePermission();
    // Editing is for products.edit; everyone else sees the product, not the buttons.
    const canEdit = can(PERMISSIONS.EDIT_PRODUCTS);
    // Cost and margin are for admins only (products.manage).
    const canSeeCost = can(PERMISSIONS.MANAGE_PRODUCTS);
    const [priceEditOpen, setPriceEditOpen] = useState(false);
    const [stockAdjustOpen, setStockAdjustOpen] = useState(false);
    // Sold by the kilo (idea 18): price and stock are typed in kilos on its page, not in these quick boxes (they take steps).
    const quickEditable = canEdit && !product.is_archived && !product.sell_unit;
    const stockStatus = getStockStatus(product);
    const availableStock = getAvailableStock(product);
    const threshold = product.low_stock_threshold || 5;
    const stockRatio = Math.min(availableStock / threshold, 2);
    const hasReserved = (product.reserved_quantity || 0) > 0;
    const margin = canSeeCost && product.cost && product.cost > 0 && product.price > 0
        ? Math.round(((product.price - product.cost) / product.price) * 100)
        : null;
    const dailyRate = computeDailySalesRate(product.times_sold_30d || 0);
    const scoreInput: ProductScoreInput = {
        id: product.id,
        price: product.price,
        cost: product.cost,
        stock_quantity: product.stock_quantity,
        reserved_quantity: product.reserved_quantity,
        low_stock_threshold: product.low_stock_threshold || 5,
        times_sold: product.times_sold || 0,
        total_revenue: product.total_revenue || 0,
        created_at: product.created_at || new Date().toISOString(),
        daily_sales_rate: dailyRate,
    };
    const healthScore = calculateProductScore(scoreInput);
    const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
    const { data: allCategories = [] } = useCategoriesQuery();
    const updateProductMutation = useUpdateProductMutation();

    return (
        <div
            className={cn(
                "bg-[var(--card-bg)] rounded-[20px] shadow-[var(--card-shadow)] overflow-hidden hover:shadow-[var(--card-shadow-hover)] transition-all",
                isSelected && "ring-2 ring-[var(--foreground)]",
                isDragging && "opacity-50"
            )}
        >
            <div className="flex items-center p-4 gap-4">
                {/* Drag Handle */}
                <button
                    {...dragListeners}
                    className={cn(
                        "p-1 hover:bg-[var(--background)] rounded-lg transition-all flex-shrink-0",
                        dragListeners
                            ? "opacity-40 hover:opacity-100 cursor-grab"
                            : "hidden"
                    )}
                >
                    <GripVertical className="w-4 h-4 text-muted" />
                </button>

                {/* Selection Checkbox */}
                <button
                    onClick={(e) => onToggleSelection(product.id, e)}
                    className="p-1 hover:bg-[var(--background)] rounded-lg transition-colors flex-shrink-0"
                    aria-label={t(isSelected ? "products.selection.deselectOne" : "products.selection.selectOne", { name: product.name })}
                >
                    {isSelected ? (
                        <CheckSquare className="w-5 h-5 text-[var(--foreground)]" />
                    ) : (
                        <Square className="w-5 h-5 text-muted" />
                    )}
                </button>

                {/* Product Image */}
                <div
                    onClick={() => onViewDetails(product)}
                    className="relative w-14 h-14 rounded-xl bg-[var(--background)] flex items-center justify-center flex-shrink-0 overflow-hidden cursor-pointer"
                >
                    {product.image_url ? (
                        <ProductThumb src={product.image_url} alt={product.name} sizes="56px" />
                    ) : (
                        <Package className="w-6 h-6 text-muted" />
                    )}
                </div>

                {/* Product Info */}
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                        <h3 dir="auto" className="font-bold text-foreground truncate">{product.name}</h3>
                        <FillerBadge isFiller={product.is_filler} className="shrink-0" />
                        {/* Inline category picker — click chip to change this product's category. */}
                    {/* Category chip — inline picker */}
                    <Popover open={categoryPickerOpen} onOpenChange={setCategoryPickerOpen}>
                    <PopoverTrigger asChild>
                    <button
                        type="button"
                        onClick={(e) => e.stopPropagation()}
                        onPointerDown={(e) => e.stopPropagation()}
                        onPointerUp={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-[var(--background)] border border-[var(--card-border)] rounded-md hover:bg-[var(--card-border)] cursor-pointer transition-colors group/catchip"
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
                                <CategoryCombobox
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
                    </div>
                    <div className="flex items-center gap-3 mt-1">
                        {product.sku && (
                            <span className="text-xs text-muted font-mono">{product.sku}</span>
                        )}
                    </div>
                    {/* Phone: price and stock live under the name; wider screens get their own columns. */}
                    <div className="flex items-center gap-3 mt-1 md:hidden text-xs">
                        <span className="font-bold text-foreground tabular-nums">{amount.productPrice(product)}</span>
                        <span className="sm:hidden">
                            <StockIndicator status={stockStatus} quantity={availableStock}
                                    formatQuantity={(n) => amount.productCount(product, n)} size="sm" />
                        </span>
                    </div>
                </div>

                {/* Stock column with progress bar */}
                <div className="hidden sm:flex flex-col items-center gap-1 w-[136px] shrink-0">
                    <Popover open={stockAdjustOpen} onOpenChange={setStockAdjustOpen}>
                        <PopoverTrigger asChild>
                            <button
                                type="button"
                                onClick={(e) => e.stopPropagation()}
                                // A product sold in sizes changes stock size by size: on its page or in the stock count.
                                disabled={!quickEditable || product.stock_by_size}
                                title={product.stock_by_size ? t("products.stock.bySizeHint") : undefined}
                                className="rounded-lg disabled:cursor-default"
                            >
                                <span className="sr-only">{t("products.actions.adjustStock")}</span>
                                <StockIndicator
                                    status={stockStatus}
                                    quantity={availableStock}
                                    formatQuantity={(n) => amount.productCount(product, n)}
                                    size="sm"
                                />
                            </button>
                        </PopoverTrigger>
                        <PopoverContent
                            align="center"
                            sideOffset={8}
                            collisionPadding={16}
                            className="w-auto p-0 border-0 bg-transparent shadow-none z-[9999]"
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
                    <div className="h-1 w-16 bg-[var(--background)] rounded-full overflow-hidden">
                        {availableStock <= 0 ? (
                            <div
                                className="h-full w-full rounded-full"
                                style={{
                                    backgroundImage:
                                        "repeating-linear-gradient(45deg, rgba(244,63,94,0.85) 0 5px, rgba(225,29,72,0.85) 5px 10px)",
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
                    {hasReserved && (
                        <span className="text-[11px] text-[var(--foreground-muted)] font-medium tabular-nums" title={t("products.stock.reservedStock")}>
                            <bdi>{t("products.stock.reservedCount", { count: product.reserved_quantity || 0 })}</bdi>
                        </span>
                    )}
                </div>

                {/* Price + Margin */}
                <div className="hidden md:flex flex-col items-end w-[120px] shrink-0">
                    <Popover open={priceEditOpen} onOpenChange={setPriceEditOpen}>
                        <PopoverTrigger asChild>
                            <button
                                type="button"
                                onClick={(e) => e.stopPropagation()}
                                disabled={!quickEditable}
                                title={quickEditable ? t("products.actions.changePrice") : undefined}
                                className="-mx-1 px-1 rounded-md text-lg font-bold text-foreground tabular-nums enabled:hover:bg-[var(--background)] enabled:cursor-text disabled:cursor-default"
                            >
                                {amount.productPrice(product)}
                            </button>
                        </PopoverTrigger>
                        <PopoverContent
                            onOpenAutoFocus={(e) => e.preventDefault()}
                            align="end"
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
                    {product.website_price != null && product.website_price !== product.price && (
                        <span className="text-xs text-muted tabular-nums">
                            {t("products.ed.storePrice", { price: formatIQD(product.website_price) })}
                        </span>
                    )}
                    {margin !== null && (
                        <span className={cn(
                            "text-xs font-medium",
                            margin > 30 ? "text-emerald-700 dark:text-emerald-400" :
                                margin > 15 ? "text-amber-700 dark:text-amber-400" :
                                    margin > 0 ? "text-orange-700 dark:text-orange-400" : "text-rose-600 dark:text-rose-400"
                        )}>
                            {margin}% {t("products.margin")}
                        </span>
                    )}
                </div>

                {/* Sales */}
                <div className="hidden lg:flex flex-col items-center w-[72px] shrink-0">
                    <p className="text-lg font-bold text-foreground">
                        {formatCount(product.times_sold || 0)}
                    </p>
                    <p className="text-xs text-muted">{t("products.soldLabel")}</p>
                </div>

                {/* Revenue */}
                <div className="hidden lg:flex flex-col items-end w-[120px] shrink-0">
                    <p className="text-lg font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                        {maskIQD(product.total_revenue || 0, showFinancials)}
                    </p>
                    <p className="text-xs text-muted">{t("products.revenue")}</p>
                </div>

                {/* Health Score */}
                <div className="hidden xl:flex items-center justify-center w-[56px] shrink-0">
                    <HealthScoreBadge score={healthScore} size="sm" />
                </div>

                {/* Visibility */}
                <div className="hidden xl:flex items-center justify-center w-[40px] shrink-0">
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            onVisibilityToggle(product);
                        }}
                        className={cn(
                            "p-1.5 rounded-lg transition-colors border",
                            product.is_visible
                                ? "bg-blue-500/10 text-blue-600 border-blue-500/20 hover:bg-blue-500/20 dark:text-blue-300"
                                : "bg-[var(--background)] text-muted border-[var(--card-border)] hover:bg-[var(--card-bg)]"
                        )}
                        title={product.is_visible ? t("products.visibleInStore") : t("products.hiddenInStore")}
                        disabled={!canEdit}
                    >
                        {product.is_visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                    </button>
                </div>

                {/* Quick Actions — always visible */}
                <QuickActionsMenu
                    product={product}
                    onEdit={() => onEdit(product)}
                    onArchive={() => onArchive(product.id)}
                    onRestore={() => onRestore(product.id)}
                    onViewDetails={() => onViewDetails(product)}
                    onDuplicate={onDuplicate ? () => onDuplicate(product) : undefined}
                    onDelete={onDelete ? () => onDelete(product) : undefined}
                    onChangePrice={() => setPriceEditOpen(true)}
                    // A product sold in sizes changes stock size by size, on its page.
                    onAdjustStock={product.stock_by_size ? undefined : () => setStockAdjustOpen(true)}
                />
            </div>
        </div>
    );
}, (prev, next) => {
    return (
        prev.product.id === next.product.id &&
        prev.product.name === next.product.name &&
        prev.product.price === next.product.price &&
        // Quick price edits save against updated_at; a stale one would read as "changed elsewhere".
        prev.product.updated_at === next.product.updated_at &&
        prev.product.cost === next.product.cost &&
        prev.product.stock_quantity === next.product.stock_quantity &&
        prev.product.reserved_quantity === next.product.reserved_quantity &&
        prev.product.image_url === next.product.image_url &&
        prev.product.is_visible === next.product.is_visible &&
        prev.product.is_archived === next.product.is_archived &&
        prev.product.times_sold === next.product.times_sold &&
        prev.product.total_revenue === next.product.total_revenue &&
        prev.product.category_id === next.product.category_id &&
        prev.product.sku === next.product.sku &&
        prev.product.low_stock_threshold === next.product.low_stock_threshold &&
        prev.isSelected === next.isSelected &&
        prev.categoryName === next.categoryName &&
        prev.isDragging === next.isDragging
    );
});
