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

const label = "block text-[12.5px] font-medium text-muted mb-2";
const stepClass =
    "w-11 h-11 shrink-0 flex items-center justify-center rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground hover:border-[var(--foreground-muted)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed";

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
        <div className="space-y-4">
            <div className="flex flex-wrap items-start gap-x-12 gap-y-5">
                {/* The setup guide lights this field alone, not the whole row (new-merchant test, 29 Nov). */}
                <div data-guide="product-stock" className="self-start">
                    <label htmlFor="product-stock" className={label}>
                        {t("products.ed.stock")}
                    </label>
                    {/* Minus left, plus right in every language, like a number line. */}
                    <div dir="ltr" className="flex items-center gap-3">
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
                            className="w-24 h-12 px-1 text-center text-[34px] font-bold tabular-nums bg-transparent border-0 border-b border-dashed border-[var(--card-border)] hover:border-[var(--foreground-muted)] rounded-none text-foreground placeholder:text-[var(--foreground-muted)] focus:outline-none focus:border-solid focus:border-[var(--pastel-yellow)] transition-colors read-only:border-transparent read-only:opacity-80 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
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
                        <p id="product-stock-by-size" dir={textDir} className="text-left mt-2 text-xs text-muted">
                            {t("products.ed.stockBySize")}
                        </p>
                    )}
                    {reservedQuantity > 0 && (
                        <p dir={textDir} className="text-left mt-2 text-[13.5px] text-muted tabular-nums">
                            <span className="font-medium text-foreground">{t("products.ed.available", { n: String(available) })}</span>
                            <span aria-hidden> · </span>
                            <span>{t("products.ed.reserved", { n: String(reservedQuantity) })}</span>
                        </p>
                    )}
                </div>

                <div>
                    <label htmlFor="product-low-stock" className={label}>
                        {t("products.ed.lowStock")}
                    </label>
                    <div className="flex items-center gap-2 h-11 w-32 px-3.5 bg-[var(--card-bg)] border border-[var(--card-border)] rounded-xl focus-within:ring-2 focus-within:ring-[var(--pastel-yellow)] transition-shadow">
                        <input
                            id="product-low-stock"
                            type="number"
                            value={formData.low_stock_threshold}
                            onChange={(e) => updateField("low_stock_threshold", parseWholeNumber(e.target.value) ?? 0)}
                            placeholder="5"
                            min={0}
                            className="w-full min-w-0 bg-transparent text-[17px] tabular-nums text-foreground placeholder:text-[var(--foreground-muted)] focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        />
                        <span className="text-[13px] text-muted shrink-0">{t("products.ed.pieces")}</span>
                    </div>
                </div>
            </div>

            {(isLowStock || isOutOfStock) && (
                <p
                    className={
                        isOutOfStock
                            ? "flex items-center gap-2 text-sm text-rose-700 dark:text-rose-300"
                            : "flex items-center gap-2 text-sm text-amber-700 dark:text-amber-300"
                    }
                >
                    <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden />
                    <span dir={textDir}>{isOutOfStock ? t("products.ed.outOfStockNote") : t("products.ed.lowStockNote", { n: available })}</span>
                </p>
            )}
        </div>
    );
}
