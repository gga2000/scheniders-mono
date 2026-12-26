"use client";

import { Loader2, ShoppingBag, TriangleAlert } from "lucide-react";
import { useEffect } from "react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import type { CreateOrderModel } from "@/components/orders/create-order/use-create-order-model";
import { useBasketRow, useSentBaskets } from "@/components/orders/create-order/use-sent-baskets";
import { PhoneEmpty } from "@/components/mobile/shell/phone-empty";
import { PhoneSheet } from "@/components/mobile/shell/phone-sheet";
import type { BasketRow, BasketState } from "@/lib/orders/basket-list";
import { cn, formatIQD } from "@/lib/utils";

interface NewOrderBasketsSheetProps {
    m: CreateOrderModel;
    open: boolean;
    onClose: () => void;
}

/** «السلال»: the baskets the team sent, newest first, with how far each got and the one thing to do next. A tap on one opens it in the form, or the order it became. */
export function NewOrderBasketsSheet({ m, open, onClose }: NewOrderBasketsSheetProps) {
    return (
        <PhoneSheet open={open} onClose={onClose} title={m.t("orders.baskets.title")} data-testid="phone-order-baskets-sheet">
            <Baskets m={m} onClose={onClose} />
        </PhoneSheet>
    );
}

function Baskets({ m, onClose }: { m: CreateOrderModel; onClose: () => void }) {
    const { t } = m;
    const { rows, now, isError, refetch } = useSentBaskets(m, true);
    // A customer may have opened or ordered one since the form opened.
    useEffect(() => { void refetch(); }, [refetch]);

    if (isError) return <PhoneEmpty name="baskets-failed" icon={TriangleAlert} title={t("orders.baskets.loadFailed")} action={{ label: t("phone.home.retry"), onClick: () => void refetch() }} alert />;
    if (rows.length === 0) return <PhoneEmpty name="baskets-none" icon={ShoppingBag} title={t("orders.baskets.empty")} />;
    return (
        <>
            <p className="pb-2.5 text-[15px] text-[var(--foreground-muted)]">{t("orders.baskets.hint")}</p>
            <ul>{rows.map((row) => <Basket key={row.id} m={m} row={row} now={now} onLeave={onClose} />)}</ul>
        </>
    );
}

const CHIP: Record<BasketState, string> = {
    opened: "bg-[#e5f0ff] text-[#1d4ed8] dark:bg-blue-500/15 dark:text-blue-300",
    ordered: "bg-[#e3f8ea] text-[#15803d] dark:bg-green-500/15 dark:text-green-300",
    sent: "bg-foreground/[0.06] text-[var(--foreground-muted)]",
    ended: "bg-foreground/[0.06] text-[var(--foreground-muted)]",
};
const ACTION = "relative flex min-h-11 shrink-0 items-center gap-2 rounded-[15px] bg-foreground/[0.06] px-[18px] text-[16px] font-bold text-foreground active:scale-[0.98] disabled:opacity-50";

function Basket({ m, row, now, onLeave }: { m: CreateOrderModel; row: BasketRow; now: number; onLeave: () => void }) {
    const { t } = m;
    const { state, photos, name, items, ago, busy, working, orderId, press, sendAgain } = useBasketRow(m, row, now, onLeave, "when-ready");
    return (
        // The press covers the whole row; its button stands over it.
        <li className="relative flex gap-3 border-t border-[var(--card-border)] py-3.5">
            <span aria-hidden="true" className="flex shrink-0 items-start">
                {photos.map((url, i) => (
                    <ThumbImg key={url} size={54} src={url} alt="" loading="lazy" decoding="async" className={cn("h-[54px] w-[54px] rounded-[15px] border-2 border-[var(--card-bg)] object-cover", i > 0 && "-ms-9")} />
                ))}
            </span>
            <div className="min-w-0 flex-1">
                <button type="button" onClick={press ?? undefined} disabled={busy || press === null} className="block w-full text-start after:absolute after:inset-0 enabled:active:opacity-70">
                    <span className="flex items-baseline justify-between gap-3">
                        <bdi className="min-w-0 truncate text-[17px] font-bold text-foreground">{name}</bdi>
                        <bdi className="shrink-0 text-[16px] font-extrabold tabular-nums text-foreground">{formatIQD(row.total)}</bdi>
                    </span>
                    <bdi className="block truncate text-[14px] text-[var(--foreground-muted)]">{items}</bdi>
                </button>
                <div className="mt-1.5 flex min-h-11 items-center justify-between gap-2">
                    <span className={cn("whitespace-nowrap rounded-full px-3 py-1 text-[14px] font-bold", CHIP[state])}>{t(`orders.baskets.state.${state}`, ago)}</span>
                    {state === "ordered" && orderId && <button type="button" onClick={() => m.viewOrder(orderId)} className={ACTION}>{t("orders.baskets.viewOrder")}</button>}
                    {(state === "opened" || state === "ended") && (
                        <button type="button" onClick={sendAgain} disabled={busy} className={ACTION}>
                            {working && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                            {t(state === "opened" ? "orders.baskets.remind" : "orders.baskets.renew")}
                        </button>
                    )}
                </div>
            </div>
        </li>
    );
}
