"use client";

import { useMemo, useState } from "react";
import { PackageCheck, PackageOpen, PackageX, CircleSlash } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useStatusLabel } from "@/hooks/use-status-label";
import { useAfterSaleIntake, useReceiveAfterSaleItem, useUndoReceiveAfterSaleItem, type PendingBackItem } from "@/hooks/use-after-sale-intake";
import { toast } from "@/hooks/use-toast";
import { daysWaiting, isOverdue, STOCKED_CONDITIONS, type IntakeCondition } from "@/lib/after-sale/intake";
import { cn, formatIQD } from "@/lib/utils";
import { orderWriteErrorMessage } from "@/lib/order-status-guard";
import { orderItemLabel } from "@/lib/orders/item-label";
import { AfterSaleOrderLink } from "./after-sale-order-link";
import { AfterSaleTakenIn } from "./after-sale-taken-in";

const CONDITIONS: Array<{ value: IntakeCondition; icon: typeof PackageCheck; tone: string }> = [
    { value: "sealed", icon: PackageCheck, tone: "hover:border-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10" },
    { value: "opened_usable", icon: PackageOpen, tone: "hover:border-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/10" },
    { value: "damaged", icon: PackageX, tone: "hover:border-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10" },
    { value: "missing", icon: CircleSlash, tone: "hover:border-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10" },
];

/**
 * The "After sale" tab of the returns inbox: every item a replacement or
 * refund is bringing back, oldest first, overdue ones on top. One tap records
 * what came back; the database moves the stock. The ones taken in lately stay
 * below, each with its undo. With `orderId` it holds only that refund or
 * replacement's lines (a scanned label).
 */
export function AfterSaleIntakePanel({ onOpenOrder, orderId, onAllReceived }: {
    onOpenOrder?: (orderId: string) => void;
    orderId?: string;
    /** The last line on show was just received. */
    onAllReceived?: () => void;
}) {
    const { t } = useLanguage();
    const statusLabel = useStatusLabel();
    const { data, isLoading, error } = useAfterSaleIntake(true);
    const receive = useReceiveAfterSaleItem();
    const undo = useUndoReceiveAfterSaleItem();
    const [busyId, setBusyId] = useState<string | null>(null);

    const now = useMemo(() => new Date(), []);
    const overdueDays = data?.overdueDays ?? 10;
    const items = (data?.items ?? []).filter((i) => !orderId || i.child.id === orderId);
    const takenIn = (data?.takenIn ?? []).filter((i) => !orderId || i.child.id === orderId);
    const overdue = items.filter((i) => isOverdue(i.created_at, now, overdueDays));
    const waiting = items.filter((i) => !isOverdue(i.created_at, now, overdueDays));

    const takeBack = (item: Pick<PendingBackItem, "id" | "name" | "variant_name">, stocked: boolean) => {
        setBusyId(item.id);
        // Awaited, not mutate(): the toast's button outlives a scanned label's panel, and must still say how it went.
        undo.mutateAsync({ itemId: item.id })
            .then(
                () => toast.success(t("intake.undo.done", { name: orderItemLabel(item) }), stocked ? { description: t("intake.undo.checkShelf") } : undefined),
                (e: unknown) => toast.error(t("intake.undo.failed"), orderWriteErrorMessage(e, t)),
            )
            .finally(() => setBusyId(null));
    };

    const handle = (item: PendingBackItem, condition: IntakeCondition) => {
        setBusyId(item.id);
        receive.mutate(
            { itemId: item.id, condition },
            {
                onSuccess: ({ counted }) => {
                    const whose = `${item.child.order_id} · ${item.child.customer_name}`;
                    toast.success(t(counted ? `intake.done.${condition}` : "intake.done.notCounted", { name: orderItemLabel(item) }), {
                        description: counted ? whose : `${t("intake.done.notCountedHint")} ${whose}`,
                        action: { label: t("returnsPage.undo"), onClick: () => takeBack(item, counted && STOCKED_CONDITIONS.includes(condition)) },
                    });
                    if (items.length === 1) onAllReceived?.();
                },
                onError: (e) => toast.error(t("intake.error"), orderWriteErrorMessage(e, t)),
                onSettled: () => setBusyId(null),
            },
        );
    };

    if (isLoading) return <p className="py-8 text-center text-sm text-muted">{t("intake.loading")}</p>;
    if (error) return <p role="alert" className="py-8 text-center text-sm text-rose-600">{t("intake.loadError")}</p>;

    const nothingWaiting = orderId ? (
        <p className="py-6 text-center text-sm font-medium text-foreground">{t("intake.afterSale.noneWaiting")}</p>
    ) : (
        <div className={cn("text-center", takenIn.length > 0 ? "py-6" : "py-12")}>
            <PackageCheck className="mx-auto mb-2 h-8 w-8 text-emerald-500" aria-hidden="true" />
            <p className="text-sm font-medium text-foreground">{t("intake.empty")}</p>
            <p className="mt-1 text-xs text-muted">{t("intake.emptyHint")}</p>
        </div>
    );

    const renderItem = (item: PendingBackItem, late: boolean) => {
        const days = daysWaiting(item.created_at, now);
        return (
            <li key={item.id} className={cn("flex flex-col gap-3 p-3 md:flex-row md:items-center", late && "bg-rose-50/60 dark:bg-rose-500/5")}>
                <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">
                        {orderItemLabel(item)} <span className="text-muted">× {item.qty}</span>
                    </p>
                    <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                        <AfterSaleOrderLink child={item.child} onOpenOrder={onOpenOrder} />
                        <span>{item.child.customer_name}</span>
                        <span>{statusLabel(item.child.status)}</span>
                        <span className="tabular-nums">{formatIQD(item.amount)}</span>
                        {item.wasOpenBox && <span className="font-medium text-amber-700 dark:text-amber-300">{t("intake.wasOpenBox")}</span>}
                        <span className={cn("tabular-nums", late && "font-semibold text-rose-700 dark:text-rose-300")}>
                            {t("intake.daysWaiting", { count: days })}
                        </span>
                    </p>
                </div>
                <div className="grid grid-cols-4 gap-1.5 md:w-[26rem]">
                    {CONDITIONS.map(({ value, icon: CIcon, tone }) => (
                        <button
                            key={value}
                            type="button"
                            disabled={busyId !== null}
                            onClick={() => handle(item, value)}
                            className={cn(
                                "flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg border border-(--card-border) px-1 text-[11px] font-medium text-foreground transition-colors disabled:opacity-40",
                                tone,
                            )}
                        >
                            <CIcon className="h-4 w-4" aria-hidden="true" />
                            {t(`intake.condition.${value}`)}
                        </button>
                    ))}
                </div>
            </li>
        );
    };

    return (
        <div className="flex max-h-[65vh] flex-col gap-4 overflow-y-auto">
            {items.length === 0 && nothingWaiting}
            {overdue.length > 0 && (
                <section aria-labelledby="intake-overdue">
                    <h3 id="intake-overdue" className="mb-2 text-xs font-semibold uppercase tracking-wide text-rose-700 dark:text-rose-300">
                        {t("intake.overdue", { count: overdue.length, days: overdueDays })}
                    </h3>
                    <ul className="divide-y divide-(--card-border) rounded-xl border border-rose-200 dark:border-rose-500/30">
                        {overdue.map((i) => renderItem(i, true))}
                    </ul>
                </section>
            )}
            {waiting.length > 0 && (
                <section aria-labelledby="intake-waiting">
                    <h3 id="intake-waiting" className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                        {t("intake.waiting", { count: waiting.length })}
                    </h3>
                    <ul className="divide-y divide-(--card-border) rounded-xl border border-(--card-border)">
                        {waiting.map((i) => renderItem(i, false))}
                    </ul>
                </section>
            )}
            {items.length > 0 && <p className="text-xs text-muted">{t("intake.legend")}</p>}
            <AfterSaleTakenIn items={takenIn} busyId={busyId} onUndo={(item) => takeBack(item, STOCKED_CONDITIONS.includes(item.condition))} onOpenOrder={onOpenOrder} />
        </div>
    );
}
