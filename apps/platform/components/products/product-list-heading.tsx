"use client";

import { ArrowDown, ArrowUp, type LucideIcon } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { usePermission } from "@/hooks/use-permission";
import { PERMISSIONS } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { useProductStore, type SortField } from "@/store/use-product-store";
import { LIST_COLUMN, LIST_ROW } from "./product-list-columns";

interface Column {
    id: "name" | "stock" | "price" | "margin" | "sold" | "revenue";
    label: string;
    /** The order the first tap gives. */
    sort: SortField;
    /** Whether that order starts from the smallest (names from the first letter). */
    ascending?: boolean;
}

const COLUMNS: Column[] = [
    { id: "name", label: "products.list.product", sort: "name", ascending: true },
    { id: "stock", label: "products.list.stock", sort: "stock" },
    { id: "price", label: "products.price", sort: "price" },
    { id: "margin", label: "products.list.margin", sort: "margin" },
    { id: "sold", label: "products.soldLabel", sort: "sales" },
    { id: "revenue", label: "products.revenue", sort: "revenue" },
];

interface ProductListHeadingProps {
    /** Rows carry a drag handle (custom order). */
    draggable: boolean;
    /** Height of the toolbar the heading sticks under, in px. */
    stickyTop: number;
}

/** The products list's column names. A tap sorts by that column, a second tap turns it around. */
export function ProductListHeading({ draggable, stickyTop }: ProductListHeadingProps) {
    const { t } = useLanguage();
    const { can } = usePermission();
    const canSeeCost = can(PERMISSIONS.MANAGE_PRODUCTS);
    const sortBy = useProductStore((s) => s.sortBy);
    const sortReversed = useProductStore((s) => s.sortReversed);
    const setSortBy = useProductStore((s) => s.setSortBy);
    const reverseSort = useProductStore((s) => s.reverseSort);

    const sortByColumn = (column: Column) => {
        // The toolbar has its own names for most and least stock: use them, so both always agree.
        if (column.sort === "stock" && (sortBy === "stock" || sortBy === "lowStock")) {
            setSortBy(sortBy === "stock" ? "lowStock" : "stock");
        } else if (sortBy === column.sort) {
            reverseSort();
        } else {
            setSortBy(column.sort);
        }
    };

    /** The arrow of the column in charge of the order: down = biggest first. */
    const arrowOf = (column: Column): LucideIcon | null => {
        if (column.sort === "stock" && sortBy === "lowStock") return ArrowUp;
        if (sortBy !== column.sort) return null;
        return (column.ascending ?? false) !== sortReversed ? ArrowUp : ArrowDown;
    };

    return (
        <div
            style={{ top: stickyTop }}
            className={cn(
                LIST_ROW,
                "sticky z-10 hidden h-10 rounded-t-[20px] border-b border-[var(--card-border)] bg-[var(--card-bg)] text-xs font-medium text-muted sm:flex",
            )}
            data-testid="product-list-heading"
        >
            {draggable && <span className={LIST_COLUMN.drag} />}
            <span className={LIST_COLUMN.select} />
            <span className={LIST_COLUMN.photo} />
            {COLUMNS.filter(({ id }) => id !== "margin" || canSeeCost).map((column) => {
                const Arrow = arrowOf(column);
                return (
                    <div key={column.id} className={LIST_COLUMN[column.id]}>
                        <button
                            type="button"
                            onClick={() => sortByColumn(column)}
                            aria-pressed={!!Arrow}
                            className={cn(
                                "-mx-1.5 inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md px-1.5 transition-colors hover:bg-[var(--background)] hover:text-foreground",
                                Arrow && "font-semibold text-foreground",
                            )}
                        >
                            {t(column.label)}
                            {Arrow && <Arrow className="h-3 w-3" aria-hidden />}
                        </button>
                    </div>
                );
            })}
            <span className={LIST_COLUMN.visibility} />
            <span className={LIST_COLUMN.actions} />
        </div>
    );
}
