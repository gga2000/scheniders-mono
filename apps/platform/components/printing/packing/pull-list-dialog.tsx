"use client";

import { useMemo, useState } from "react";
import { ArrowRight, Check, ClipboardList, Package, Printer } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@scheniders/ui/dialog";
import { ProductThumb } from "@/components/products/product-thumb";
import { DeskChip } from "@/components/printing/desk-chip";
import { useLanguage } from "@/hooks/use-language";
import { useStockTodayQuery } from "@/hooks/use-stock-today-query";
import { buildPullList, pullPieces } from "@/lib/packing/pull-list";
import { pullListDocument } from "@/lib/packing/pull-list-print";
import { printHtmlDocument } from "@/lib/print-html";
import { cn } from "@/lib/utils";
import type { Order } from "@/lib/supabase";

interface PullListDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** The ticked orders: the run being prepared. */
    orders: readonly Order[];
    /** Closes the list and opens the packing station. */
    onStartPacking: () => void;
}

const numberFormat = new Intl.NumberFormat("en-US");

/**
 * The pull list: every product the ticked orders need, summed, with what the
 * shelf holds. The packer ticks each line as it comes off the shelf; the ticks
 * are a working aid for this visit and are not saved.
 */
export function PullListDialog({ open, onOpenChange, orders, onStartPacking }: PullListDialogProps) {
    const { t } = useLanguage();
    const stock = useStockTodayQuery(open, { live: false });
    const lines = useMemo(() => buildPullList(orders, stock.data ?? []), [orders, stock.data]);
    const [pulled, setPulled] = useState<ReadonlySet<string>>(new Set());
    const pieces = pullPieces(lines);
    const done = lines.filter((line) => pulled.has(line.key)).length;

    const toggle = (key: string) =>
        setPulled((prev) => {
            const next = new Set(prev);
            if (!next.delete(key)) next.add(key);
            return next;
        });

    const print = () =>
        printHtmlDocument(
            pullListDocument(lines, {
                title: t("packing.pull.title"),
                summary: t("packing.pull.subtitle", { pieces: numberFormat.format(pieces), orders: numberFormat.format(orders.length) }),
                openBox: t("packing.chip.openBox"),
            }),
        );

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent flush hideCloseButton className="bidi-text gap-0 md:max-w-[640px]">
                <div className="flex items-start gap-4 px-6 pb-4 pt-6">
                    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[var(--ink)] text-white dark:bg-white/10">
                        <ClipboardList className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                        <DialogTitle className="text-xl font-bold tracking-tight text-foreground">{t("packing.pull.title")}</DialogTitle>
                        <DialogDescription dir="auto" className="mt-0.5 text-left text-sm text-muted">
                            {t("packing.pull.subtitle", { pieces: numberFormat.format(pieces), orders: numberFormat.format(orders.length) })}
                        </DialogDescription>
                    </div>
                    {lines.length > 0 && (
                        <span className="shrink-0 rounded-full bg-[var(--background)] px-3 py-1 font-mono text-xs tabular-nums text-foreground">
                            {t("packing.pull.pulled", { done, total: lines.length })}
                        </span>
                    )}
                </div>

                <ul className="max-h-[min(58vh,560px)] divide-y divide-[var(--card-border)] overflow-y-auto border-y border-[var(--card-border)]">
                    {lines.length === 0 && <li className="p-10 text-center text-sm text-muted">{t("packing.pull.empty")}</li>}
                    {lines.map((line) => {
                        const isPulled = pulled.has(line.key);
                        return (
                            <li key={line.key}>
                                <button
                                    type="button"
                                    onClick={() => toggle(line.key)}
                                    aria-pressed={isPulled}
                                    className={cn("flex w-full items-center gap-4 px-6 py-3 text-start transition-colors hover:bg-[var(--background)]", isPulled && "opacity-55")}
                                >
                                    <span
                                        className={cn(
                                            "grid h-6 w-6 shrink-0 place-items-center rounded-md border",
                                            isPulled ? "border-emerald-600 bg-emerald-600 text-white" : "border-[var(--card-border)]",
                                        )}
                                    >
                                        {isPulled && <Check className="h-4 w-4" />}
                                    </span>
                                    <span className="relative grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-[var(--background)] text-muted">
                                        {line.imageUrl ? <ProductThumb src={line.imageUrl} alt="" sizes="56px" /> : <Package className="h-5 w-5" />}
                                    </span>
                                    <span className="min-w-0 flex-1">
                                        <span className={cn("block truncate text-sm font-semibold text-foreground", isPulled && "line-through")}>
                                            {line.name}
                                            {line.variantName && <span className="font-normal text-muted"> · {line.variantName}</span>}
                                        </span>
                                        <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                                            <span>{t("packing.pull.inOrders", { count: line.orders })}</span>
                                            {line.openBox && <DeskChip tone="info">{t("packing.chip.openBox")}</DeskChip>}
                                            {line.onHand !== null &&
                                                (line.short ? (
                                                    <DeskChip tone="bad">{t("packing.pull.short", { count: line.onHand })}</DeskChip>
                                                ) : (
                                                    <span>· {t("packing.pull.onShelf", { count: line.onHand })}</span>
                                                ))}
                                        </span>
                                    </span>
                                    <span className="shrink-0 text-end">
                                        <span className="block font-mono text-2xl font-bold tabular-nums leading-none text-foreground">{line.amount ?? numberFormat.format(line.pieces)}</span>
                                        <span className="text-[11px] text-muted">{t("packing.pull.unit")}</span>
                                    </span>
                                </button>
                            </li>
                        );
                    })}
                </ul>

                <div className="flex items-center gap-2 px-6 py-4">
                    <button
                        type="button"
                        onClick={print}
                        disabled={lines.length === 0}
                        className="flex h-10 items-center gap-2 rounded-xl border border-[var(--card-border)] px-4 text-sm font-semibold text-foreground hover:bg-[var(--background)] disabled:opacity-50"
                    >
                        <Printer className="h-4 w-4" /> {t("packing.pull.print")}
                    </button>
                    <span className="flex-1" />
                    <button type="button" onClick={() => onOpenChange(false)} className="h-10 rounded-xl px-4 text-sm font-medium text-muted hover:text-foreground">
                        {t("packing.pull.close")}
                    </button>
                    <button
                        type="button"
                        onClick={onStartPacking}
                        disabled={lines.length === 0}
                        className="flex h-10 items-center gap-2 rounded-xl bg-[var(--ink)] px-5 text-sm font-semibold text-white disabled:opacity-50"
                    >
                        {t("packing.pull.next")} <ArrowRight className="h-4 w-4" />
                    </button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
