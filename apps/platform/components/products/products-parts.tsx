"use client";

import type { ComponentProps } from "react";
import { Loader2 } from "lucide-react";
import { LazyPart } from "@/components/layout/lazy-part";
import type { BulkActionsBar } from "./bulk-actions-bar";
import type { CategoryCombobox } from "./category-combobox";
import type { ProductDeleteDialog } from "./product-delete-dialog";
import type { StockCountDialog } from "./stock-count-dialog";

// What the products page opens on a tap. The products do not wait for their
// code: it downloads once the page is quiet (app/products/page.tsx), or on the tap.
export const loadBulkActionsBar = () => import("./bulk-actions-bar").then((m) => m.BulkActionsBar);
export const loadCategoryCombobox = () => import("./category-combobox").then((m) => m.CategoryCombobox);
export const loadProductDeleteDialog = () => import("./product-delete-dialog").then((m) => m.ProductDeleteDialog);
export const loadStockCountDialog = () => import("./stock-count-dialog").then((m) => m.StockCountDialog);

const WAITING = (
    <div aria-busy="true" className="flex h-32 items-center justify-center rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-xl">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
    </div>
);

/** The bar over the ticked products. It stays after its first use: the undo of a change outlives the ticks. */
export function ProductsBulkBar(props: ComponentProps<typeof BulkActionsBar>) {
    return <LazyPart load={loadBulkActionsBar} when={props.selectedCount > 0} props={props} />;
}

export function ProductsDeleteDialog(props: ComponentProps<typeof ProductDeleteDialog>) {
    return <LazyPart load={loadProductDeleteDialog} when={props.products.length > 0} props={props} onFail={() => props.onOpenChange(false)} />;
}

export function ProductsStockCount(props: ComponentProps<typeof StockCountDialog>) {
    return <LazyPart load={loadStockCountDialog} when={props.open} props={props} onFail={() => props.onOpenChange(false)} />;
}

/** The categories a product card opens under its chip. */
export function CardCategoryPicker(props: ComponentProps<typeof CategoryCombobox>) {
    return <LazyPart load={loadCategoryCombobox} when props={props} onFail={() => props.onOpenChange?.(false)} fallback={WAITING} />;
}
