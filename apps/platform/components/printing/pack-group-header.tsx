"use client";

import { Boxes, Container, Layers, Package, PackagePlus, Repeat, Undo2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PackKind } from "@/lib/dispatch-queue";
import { useLanguage } from "@/hooks/use-language";
import { ProductThumb } from "@/components/products/product-thumb";

interface PackGroupHeaderProps {
    kind: PackKind;
    label: string;
    orderCount: number;
    /** Units to pull from the shelf for the group (one-product groups and same-set groups). */
    pieces: number | null;
    allTicked: boolean;
    /** False when nothing in the group can print. */
    canTick: boolean;
    onToggle: () => void;
    /** The product's photo, for a one-product group: the packer sees what to pull. */
    imageUrl?: string | null;
    /** Orders of the group already checked at the packing station; shown once packing has started on the desk. */
    packed?: number | null;
}

const ICON = { item: Package, single: Boxes, bundle: PackagePlus, multi: Layers, big: Container, replacement: Repeat, refund: Undo2 } as const;

/** One packing group's band: tick the whole group, see how many to pull. */
export function PackGroupHeader({ kind, label, orderCount, pieces, allTicked, canTick, onToggle, imageUrl, packed }: PackGroupHeaderProps) {
    const { t } = useLanguage();
    const Icon = ICON[kind];
    return (
        <div className="flex min-h-[57px] items-center gap-3 border-b border-[var(--card-border)] bg-[var(--background)] px-5 py-2.5">
            <input
                type="checkbox"
                checked={allTicked}
                disabled={!canTick}
                onChange={onToggle}
                aria-label={label}
                className="h-[18px] w-[18px] shrink-0 cursor-pointer rounded-md accent-[var(--foreground)] disabled:cursor-not-allowed"
            />
            {imageUrl ? (
                <span className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-[var(--card-bg)]">
                    <ProductThumb src={imageUrl} alt="" sizes="36px" />
                </span>
            ) : (
                <Icon className="h-4 w-4 shrink-0 text-muted" />
            )}
            <span className="line-clamp-2 min-w-0 text-sm font-semibold leading-tight text-foreground" title={label}>{label}</span>
            <span className="shrink-0 whitespace-nowrap font-mono text-xs tabular-nums text-muted">{t("printing.groupOrders", { count: orderCount })}</span>
            {packed != null && (
                <bdi
                    data-testid="group-packed"
                    className={cn(
                        "ms-auto shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium",
                        packed >= orderCount ? "bg-emerald-600 text-white" : "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300",
                    )}
                >
                    {t("packing.group.progress", { done: packed, total: orderCount })}
                </bdi>
            )}
            {pieces !== null && (
                <span className={cn("shrink-0 whitespace-nowrap rounded-full", packed == null && "ms-auto", "bg-[var(--card-bg)] px-2.5 py-0.5 text-xs font-medium text-foreground")}>
                    {t("printing.groupPieces", { count: pieces })}
                </span>
            )}
        </div>
    );
}
