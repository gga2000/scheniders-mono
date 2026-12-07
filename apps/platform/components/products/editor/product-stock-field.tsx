"use client";

import { AlertTriangle, Minus, Plus } from "lucide-react";
import type { ProductEditorFormData } from "@/hooks/use-product-editor";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { parseWholeNumber } from "@/lib/utils";

/**
 * Units on the shelf. A product sold in sizes keeps its stock on its sizes
 * (B10), so its shelf count is the total of its enabled sizes.
 */
export function shelfStock(formData: ProductEditorFormData): { stock: number; bySize: boolean } {
    const sizes = formData.variants.filter((v) => v.is_enabled !== false);
    if (sizes.length === 0) return { stock: formData.stock_quantity, bySize: false };
    return { stock: sizes.reduce((sum, v) => sum + (v.stock_quantity || 0), 0), bySize: true };
}

interface ProductStockFieldProps {
    formData: ProductEditorFormData;
    updateField: <K extends keyof ProductEditorFormData>(field: K, value: ProductEditorFormData[K]) => void;
    reservedQuantity?: number;
}

const stepClass =
    "w-11 h-11 shrink-0 flex items-center justify-center rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground hover:bg-[var(--background)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed";

/** Shelf count with − / +, what is free to sell, and the low-stock line: the stock a merchant changes daily. */
export function ProductStockField({ formData, updateField, reservedQuantity = 0 }: ProductStockFieldProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const { stock, bySize } = shelfStock(formData);
    const available = stock - reservedQuantity;
    const isLowStock = available > 0 && available <= formData.low_stock_threshold;
    const isOutOfStock = available <= 0;
    const setStock = (n: number) => updateField("stock_quantity", Math.max(0, n));

    return (
        <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-4">
                {/* The setup guide lights this field alone, not the whole box; self-start
                    keeps the light as tall as the field, not the grid row (new-merchant test, 29 Nov). */}
                <div data-guide="product-stock" className="self-start">
                    <label htmlFor="product-stock" className="block text-sm font-medium text-foreground mb-2">
                        {t("products.ed.stock")}
                    </label>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setStock(stock - 1)}
                            disabled={bySize || stock <= 0}
                            aria-label={t("products.ed.stockLess")}
                            className={stepClass}
                        >
                            <Minus className="w-4 h-4" />
                        </button>
                        <input
                            id="product-stock"
                            type="number"
                            // 0 shows as the empty field with its "0" placeholder: a
                            // number input keeps a typed-after "0", so 20 read "020".
                            value={stock === 0 ? "" : stock}
                            onChange={(e) => updateField("stock_quantity", parseWholeNumber(e.target.value) ?? 0)}
                            readOnly={bySize}
                            aria-describedby={bySize ? "product-stock-by-size" : undefined}
                            placeholder="0"
                            min={0}
                            className="w-full min-w-0 px-4 py-2.5 text-center text-lg font-semibold tabular-nums bg-[var(--background)] border border-[var(--card-border)] rounded-xl text-foreground placeholder:text-[var(--foreground-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)] transition-all read-only:opacity-70"
                        />
                        <button
                            type="button"
                            onClick={() => setStock(stock + 1)}
                            disabled={bySize}
                            aria-label={t("products.ed.stockMore")}
                            className={stepClass}
                        >
                            <Plus className="w-4 h-4" />
                        </button>
                    </div>
                    {bySize && (
                        <p id="product-stock-by-size" dir={textDir} className="text-left mt-1.5 text-xs text-muted">
                            {t("products.ed.stockBySize")}
                        </p>
                    )}
                </div>

                <div>
                    <label htmlFor="product-low-stock" className="block text-sm font-medium text-foreground mb-2">
                        {t("products.ed.lowStock")}
                    </label>
                    <input
                        id="product-low-stock"
                        type="number"
                        value={formData.low_stock_threshold}
                        onChange={(e) => updateField("low_stock_threshold", parseWholeNumber(e.target.value) ?? 0)}
                        placeholder="5"
                        min={0}
                        className="w-full px-4 py-2.5 tabular-nums bg-[var(--background)] border border-[var(--card-border)] rounded-xl text-foreground placeholder:text-[var(--foreground-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)] transition-all"
                    />
                </div>
            </div>

            {reservedQuantity > 0 && (
                <p dir={textDir} className="text-left text-sm text-muted tabular-nums">
                    <span className="font-medium text-foreground">{t("products.ed.available", { n: String(available) })}</span>
                    <span aria-hidden> · </span>
                    <span>{t("products.ed.reserved", { n: String(reservedQuantity) })}</span>
                </p>
            )}

            {(isLowStock || isOutOfStock) && (
                <div
                    className={
                        isOutOfStock
                            ? "flex items-center gap-2 px-3 py-2 bg-rose-50 border border-rose-200 rounded-xl dark:bg-rose-500/15 dark:border-rose-500/30"
                            : "flex items-center gap-2 px-3 py-2 bg-amber-50 border border-amber-200 rounded-xl dark:bg-amber-500/15 dark:border-amber-500/30"
                    }
                >
                    <AlertTriangle className={isOutOfStock ? "w-4 h-4 shrink-0 text-rose-600 dark:text-rose-300" : "w-4 h-4 shrink-0 text-amber-600 dark:text-amber-300"} />
                    <p dir={textDir} className={isOutOfStock ? "text-left text-sm text-rose-700 dark:text-rose-300" : "text-left text-sm text-amber-700 dark:text-amber-300"}>
                        {isOutOfStock ? t("products.ed.outOfStockNote") : t("products.ed.lowStockNote", { n: available })}
                    </p>
                </div>
            )}
        </div>
    );
}
