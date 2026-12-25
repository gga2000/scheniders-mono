"use client";

import Link from "next/link";
import { Switch } from "@scheniders/ui/switch";
import { ProductThumb } from "@/components/offers/offers-ui";
import { useLanguage } from "@/hooks/use-language";
import { useLineAmount } from "@/hooks/use-line-amount";
import { canType, onOwnPage, rowNow, type RowEdit, type SheetField, type SheetRights, type SheetValues } from "@/lib/products/sheet-model";
import type { Product } from "@/lib/supabase";
import { cn, formatCount } from "@/lib/utils";
import { SheetNumberCell } from "./sheet-number-cell";

interface ProductSheetRowProps {
    product: Product;
    edit: RowEdit | undefined;
    index: number;
    rights: SheetRights;
    showCost: boolean;
    /** The grid classes shared with the column names. */
    grid: string;
    last: boolean;
    onType: <F extends SheetField>(product: Product, field: F, value: SheetValues[F]) => void;
}

export function ProductSheetRow({ product, edit, index, rights, showCost, grid, last, onType }: ProductSheetRowProps) {
    const { t } = useLanguage();
    const amount = useLineAmount();
    const now = rowNow(product, edit);
    const profit = now.cost === null || now.price === 0 || onOwnPage(product, "price") || onOwnPage(product, "cost") ? null : now.price - now.cost;
    const page = `/products/${product.id}/edit`;
    /** Why a number opens the product's page: its sizes have their own. Something sold by weight says its unit in the number. */
    const bySize = (field: "price" | "cost") => (!product.sell_unit && onOwnPage(product, field) ? t(field === "price" ? "sheet.sizePrices" : "sheet.sizeCosts") : null);
    return (
        <div className={cn(grid, "h-full", !last && "border-b border-[var(--card-border)]")} data-testid={`sheet-row-${product.id}`}>
            <Link href={page} className="group flex min-w-0 items-center gap-3 px-4">
                <ProductThumb src={product.image_url} size={40} className="rounded-lg" />
                <bdi className={cn("truncate text-sm font-semibold group-hover:underline", now.is_visible ? "text-foreground" : "text-muted")}>{product.name}</bdi>
            </Link>
            <SheetNumberCell
                cell={`price:${index}`}
                label={t("sheet.priceOf", { name: product.name })}
                value={now.price}
                was={edit?.price?.was}
                locked={canType(product, "price", rights) ? null : amount.productPrice(product)}
                href={onOwnPage(product, "price") ? page : null}
                note={bySize("price") ?? (product.website_price != null && product.website_price !== now.price ? t("sheet.website", { price: formatCount(product.website_price) }) : null)}
                invalid={now.price === 0}
                onChange={(v) => onType(product, "price", v)}
            />
            {showCost && (
                <>
                    <SheetNumberCell
                        cell={`cost:${index}`}
                        label={t("sheet.costOf", { name: product.name })}
                        value={now.cost ?? 0}
                        was={edit?.cost ? (edit.cost.was ?? 0) : undefined}
                        placeholder={t("sheet.addCost")}
                        locked={canType(product, "cost", rights) ? null : now.cost === null ? "–" : amount.productPrice({ ...product, price: now.cost })}
                        href={onOwnPage(product, "cost") ? page : null}
                        note={bySize("cost")}
                        onChange={(v) => onType(product, "cost", v || null)}
                    />
                    <span className={cn("flex items-center px-4 text-sm font-semibold tabular-nums", profit !== null && profit < 0 ? "text-[#C81E32] dark:text-[#F87171]" : "text-foreground")}>
                        {profit === null ? <span className="text-muted">–</span> : `${profit < 0 ? "−" : ""}${formatCount(Math.abs(profit))}`}
                    </span>
                </>
            )}
            <SheetNumberCell
                cell={`stock:${index}`}
                label={t("sheet.stockOf", { name: product.name })}
                value={now.stock}
                was={edit?.stock?.was}
                zero
                locked={canType(product, "stock", rights) ? null : (amount.productCount(product, now.stock) ?? formatCount(now.stock))}
                href={onOwnPage(product, "stock") ? page : null}
                note={product.stock_by_size ? t("sheet.bySize") : product.reserved_quantity > 0 ? t("products.stock.reservedCount", { count: product.reserved_quantity }) : null}
                onChange={(v) => onType(product, "stock", v)}
            />
            <span className={cn("flex items-center px-4", edit?.is_visible && "bg-[#EFFF00]/70 dark:bg-[#EFFF00]/25")}>
                <Switch
                    checked={now.is_visible}
                    disabled={!canType(product, "is_visible", rights)}
                    onCheckedChange={(on) => onType(product, "is_visible", on)}
                    aria-label={t("sheet.visibleOf", { name: product.name })}
                />
            </span>
        </div>
    );
}
