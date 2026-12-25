"use client";

import type { ClipboardEvent, KeyboardEvent } from "react";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import { ClipboardPaste } from "lucide-react";
import { useDocumentOffsetTop } from "@/hooks/use-document-offset-top";
import { useLanguage } from "@/hooks/use-language";
import { usePermission } from "@/hooks/use-permission";
import { useProductSheet } from "@/hooks/use-product-sheet";
import { toast } from "@/hooks/use-toast";
import { PERMISSIONS } from "@/lib/permissions";
import { canType, NUMBER_FIELDS, pasteCells, typeCell, type NumberField, type SheetField, type SheetRights, type SheetValues } from "@/lib/products/sheet-model";
import type { Product } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { ProductSheetRow } from "./product-sheet-row";
import { SHEET_GRID, SHEET_GRID_NO_COST, SHEET_ROW } from "./sheet-columns";

interface ProductSheetViewProps {
    products: Product[];
    /** Height of the sticky toolbar above: the column names stick right under it. */
    stickyTop: number;
}

/** The cell an event came from, off its data-cell ("price:12"). */
function cellOf(target: EventTarget): { field: NumberField; row: number } | null {
    const at = target instanceof HTMLElement ? target.closest<HTMLElement>("[data-cell]")?.dataset.cell?.split(":") : undefined;
    const field = NUMBER_FIELDS.find((f) => f === at?.[0]);
    return at && field ? { field, row: Number(at[1]) } : null;
}

/**
 * «جدول تعديل»: price, cost, stock and shown or hidden of every product, typed
 * into like a sheet. Enter and the up and down arrows move between rows, and a
 * column copied from Excel pastes down. Nothing is saved until «احفظ الكل» in
 * the bar at the bottom (ProductSheetBar).
 */
export function ProductSheetView({ products, stickyTop }: ProductSheetViewProps) {
    const { t } = useLanguage();
    const { can } = usePermission();
    const sheet = useProductSheet();
    const { edits, change, saving } = sheet;
    const manage = can(PERMISSIONS.MANAGE_PRODUCTS);
    const rights: SheetRights = { manage: manage && !saving, edit: can(PERMISSIONS.EDIT_PRODUCTS) && !saving };
    const showCost = manage || can(PERMISSIONS.VIEW_FINANCIALS);
    const grid = showCost ? SHEET_GRID : SHEET_GRID_NO_COST;

    const { top: scrollMargin, ref: listRef } = useDocumentOffsetTop<HTMLDivElement>();
    const rows = useWindowVirtualizer({ count: products.length, estimateSize: () => SHEET_ROW, overscan: 8, scrollMargin });

    const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
        const step = e.key === "Enter" || e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
        const at = step === 0 ? null : cellOf(e.target);
        if (!at) return;
        e.preventDefault();
        let row = at.row + step;
        while (products[row] && !canType(products[row], at.field, rights)) row += step;
        if (!products[row]) return;
        rows.scrollToIndex(row);
        const table = e.currentTarget;
        // A row that was off the screen exists only after the scroll has drawn it.
        requestAnimationFrame(() => {
            const input = table.querySelector<HTMLInputElement>(`[data-cell="${at.field}:${row}"] input`);
            input?.focus();
            input?.select();
        });
    };

    const onPaste = (e: ClipboardEvent<HTMLDivElement>) => {
        const at = cellOf(e.target);
        const pasted = at && pasteCells(edits, products, at, e.clipboardData.getData("text"), rights);
        if (!pasted) return;
        e.preventDefault();
        change(pasted.edits);
        if (pasted.left > 0) toast.warning(t("sheet.pasteLeft", { count: pasted.left }));
    };

    const type = <F extends SheetField>(product: Product, field: F, value: SheetValues[F]) => change(typeCell(edits, product, field, value));

    const names = [
        t("products.list.product"),
        t("products.price"),
        ...(showCost ? [t("productReport.cost"), t("sheet.profit")] : []),
        t("sheet.stock"),
        t("products.ed.showInStore"),
    ];

    return (
        <div data-testid="product-sheet">
            {manage && (
                <p className="mb-3 flex items-center gap-2 text-sm text-muted">
                    <ClipboardPaste className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <bdi>{t("sheet.pasteHint")}</bdi>
                </p>
            )}
            <div className="max-lg:overflow-x-auto">
            <div className="min-w-[900px] rounded-[20px] border border-[var(--card-border)] bg-[var(--card-bg)]">
                <div style={{ top: stickyTop }} className={cn(grid, "sticky z-10 h-11 rounded-t-[20px] border-b border-[var(--card-border)] bg-[var(--card-bg)] text-[13px] font-semibold text-muted")}>
                    {names.map((name) => (
                        <span key={name} className="flex items-center px-4">
                            {name}
                        </span>
                    ))}
                </div>
                <div ref={listRef} className="relative" style={{ height: rows.getTotalSize() }} onKeyDown={onKeyDown} onPaste={onPaste}>
                    {rows.getVirtualItems().map(({ index, start }) => {
                        const product = products[index];
                        return (
                            <div key={product.id} className="absolute inset-x-0 top-0" style={{ height: SHEET_ROW, transform: `translateY(${start - scrollMargin}px)` }}>
                                <ProductSheetRow product={product} edit={edits[product.id]} index={index} rights={rights} showCost={showCost} grid={grid} last={index === products.length - 1} onType={type} />
                            </div>
                        );
                    })}
                </div>
            </div>
            </div>
        </div>
    );
}
