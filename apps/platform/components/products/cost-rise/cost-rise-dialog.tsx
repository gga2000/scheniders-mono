"use client";

import { useState } from "react";
import { TrendingUp } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@scheniders/ui/dialog";
import { PRIMARY_BTN, QUIET_BTN } from "@/components/offers/offers-ui";
import { useKeepPrices, useRaisePrices, useUndoRaise } from "@/hooks/use-cost-rises";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { productWriteErrorKey } from "@/lib/product-write-error";
import { priceRaise, type RiseRow } from "@/lib/products/cost-rise";
import { CostRiseTableRow } from "./cost-rise-table-row";

/**
 * The products whose cost went up, each with a new price that brings the
 * profit back. The merchant ticks, corrects a price, then raises the ticked
 * ones or keeps their prices as they are.
 */
export function CostRiseDialog({ rows, onClose }: { rows: readonly RiseRow[]; onClose: () => void }) {
    const { t } = useLanguage();
    const [off, setOff] = useState<ReadonlySet<string>>(new Set());
    const [typed, setTyped] = useState<Readonly<Record<string, number>>>({});
    const raise = useRaisePrices();
    const undo = useUndoRaise();
    const keep = useKeepPrices();
    const busy = raise.isPending || keep.isPending;
    const ticked = rows.filter((r) => !off.has(r.id));
    const priceOf = (row: RiseRow) => typed[row.id] ?? row.suggested;
    const ready = ticked.length > 0 && ticked.every((r) => priceOf(r) > 0);

    const toggle = (id: string) =>
        setOff((was) => {
            const next = new Set(was);
            if (!next.delete(id)) next.add(id);
            return next;
        });

    /** The dialog stays while there are products left to decide on. */
    const done = () => {
        if (ticked.length === rows.length) onClose();
        else setOff(new Set());
    };

    const raiseTicked = async () => {
        const raises = ticked.map((r) => priceRaise(r, priceOf(r)));
        const previous = ticked.map((r, i) => ({
            id: r.id,
            price: r.product.price,
            compare_at_price: r.product.compare_at_price ?? null,
            website_price: r.product.website_price ?? null,
            currentPrice: raises[i].price,
            restoreCompareAt: raises[i].clearCompareAt,
            restoreWebsite: raises[i].websitePrice !== null,
        }));
        try {
            await raise.mutateAsync(raises);
        } catch (err) {
            toast.error(t(productWriteErrorKey(err)));
            return;
        }
        toast({
            title: ticked.length === 1 ? t("costRise.raisedOne", { name: ticked[0].product.name }) : t("costRise.raised", { count: ticked.length }),
            variant: "success",
            duration: 10000,
            action: {
                label: t("products.bulk.undo"),
                onClick: () => undo.mutate(previous, { onError: (err) => toast.error(t(productWriteErrorKey(err))) }),
            },
        });
        done();
    };

    const keepTicked = async () => {
        try {
            await keep.mutateAsync(ticked.map((r) => r.id));
        } catch (err) {
            toast.error(t(productWriteErrorKey(err)));
            return;
        }
        toast.success(t("costRise.kept"));
        done();
    };

    return (
        <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
            <DialogContent className="md:max-w-4xl" data-testid="cost-rise-dialog">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2.5">
                        <TrendingUp className="h-5 w-5 text-[#C81E32] dark:text-[#F87171]" aria-hidden="true" />
                        {t("costRise.title")}
                    </DialogTitle>
                    <DialogDescription className="text-left" dir="auto">
                        {t("costRise.hint")}
                    </DialogDescription>
                </DialogHeader>
                <table className="mt-5 w-full table-fixed text-left">
                    <thead>
                        <tr className="border-b border-[var(--card-border)] text-xs font-semibold text-muted">
                            <th className="w-11 pb-2" aria-label={t("costRise.pick")} />
                            <th className="pb-2 font-semibold">{t("products.list.product")}</th>
                            <th className="w-[150px] pb-2 font-semibold">{t("costRise.cost")}</th>
                            <th className="w-[190px] pb-2 font-semibold">{t("costRise.newPrice")}</th>
                            <th className="w-[130px] pb-2 font-semibold">{t("costRise.profit")}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((row) => (
                            <CostRiseTableRow
                                key={row.id}
                                row={row}
                                on={!off.has(row.id)}
                                price={priceOf(row)}
                                onToggle={() => toggle(row.id)}
                                onPrice={(price) => setTyped((was) => ({ ...was, [row.id]: price }))}
                            />
                        ))}
                    </tbody>
                </table>
                <div className="mt-6 flex items-center justify-end gap-3">
                    <button type="button" className={QUIET_BTN} disabled={busy || ticked.length === 0} onClick={() => void keepTicked()} data-testid="cost-rise-keep">
                        {t("costRise.keep")}
                    </button>
                    <button type="button" className={PRIMARY_BTN} disabled={busy || !ready} onClick={() => void raiseTicked()} data-testid="cost-rise-raise">
                        {t("costRise.raise", { count: ticked.length })}
                    </button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
