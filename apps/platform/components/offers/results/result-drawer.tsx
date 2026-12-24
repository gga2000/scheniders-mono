"use client";

import Link from "next/link";
import { ArrowUpRight, X } from "lucide-react";
import { Dialog, DialogDescription, DialogTitle, DialogWindowContent } from "@scheniders/ui/dialog";
import { useLanguage } from "@/hooks/use-language";
import { useOfferResultDetail, type ResultOrder } from "@/hooks/use-offer-results";
import { useStatusLabel } from "@/hooks/use-status-label";
import { OrderStatusIcon } from "@/lib/order-status-icons";
import { shortDay } from "@/lib/offers/offer-dates";
import { baghdadDay } from "@/lib/offers/builder-model";
import { OUTCOMES, dayBars, type ResultPeriod, type ResultRow } from "@/lib/offers/offer-results";
import { cn } from "@/lib/utils";
import { CARD, ICON_BTN, QUIET_BTN } from "../offers-ui";
import { DayBars } from "./day-bars";
import { LiveMark } from "./live-mark";
import { MoneyFigure } from "./money-figure";
import { OutcomeBar } from "./outcome-bar";
import { OUTCOME_LOOK } from "./outcome-look";
import type { ResultFace } from "./use-result-face";

/** Orders the detail returns at most (offer_result_detail). */
const MOST_ORDERS = 100;

/** Where the offer is changed; a code's place is the store editor. */
function editHref(row: ResultRow): string | null {
    if (row.live === null) return null;
    return row.kind === "offer" ? `/offers/builder?offer=${row.ids[0]}` : "/offers";
}

/** One offer opened at the side: its figures, the shopper's path to it, its
 *  days and the orders behind the numbers. */
export function ResultDrawer({ row, face, period, now, onClose }: { row: ResultRow; face: ResultFace; period: ResultPeriod; now: number; onClose: () => void }) {
    const { t } = useLanguage();
    const detail = useOfferResultDetail(row, period);
    const bars = dayBars(detail.data?.daily ?? [], period, now);
    const weekly = bars.length > 0 && bars[bars.length - 1].from !== bars[bars.length - 1].to;
    const href = editHref(row);
    const path =
        row.shown !== null && row.taken !== null && row.shown > 0
            ? [
                  { key: "shown", label: t("offers.res.d.shown"), n: row.shown },
                  { key: "taken", label: t("offers.res.d.taken"), n: row.taken },
                  { key: "delivered", label: t("offers.res.o.delivered"), n: row.delivered },
              ]
            : null;

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogWindowContent
                className="bottom-4 right-4 top-4 w-[min(560px,calc(100vw-2rem))] rounded-[24px] border border-[var(--card-border)] bg-[var(--background)] shadow-2xl"
                overlayClassName="bg-black/25"
                data-testid="offer-result-drawer"
            >
                <header className="flex items-start gap-4 border-b border-[var(--card-border)] bg-[var(--card-bg)] p-5">
                    {face.picture(56)}
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <DialogTitle className="text-left text-lg font-black leading-snug text-foreground" dir="auto">
                            {face.title}
                        </DialogTitle>
                        <DialogDescription asChild>
                            <div className="flex items-center gap-3 text-xs font-semibold text-muted">
                                <span>{face.place}</span>
                                <LiveMark row={row} />
                                <span dir="auto">{t(`offers.res.days.${period}`)}</span>
                            </div>
                        </DialogDescription>
                    </div>
                    <button type="button" onClick={onClose} aria-label={t("offers.res.d.close")} className={ICON_BTN}>
                        <X className="h-4 w-4" />
                    </button>
                </header>

                <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-5">
                    {(row.kept !== null || row.saved !== null) && (
                        <div className={cn("grid gap-4", row.kept !== null && row.saved !== null && "grid-cols-[1.3fr_1fr]")}>
                            {row.kept !== null && (
                                <div className="flex flex-col gap-3 rounded-[24px] bg-[#EFFF00] p-5 text-[#121212]">
                                    <p className="text-left text-sm font-bold">{t("offers.res.kept")}</p>
                                    <MoneyFigure amount={row.kept} plain className="text-[36px] font-black leading-none tracking-[-0.03em]" />
                                    <p className="flex flex-wrap gap-x-3 text-[11px] font-semibold text-[#121212]/70">
                                        <span dir="auto">{t(row.saved === null ? "offers.res.piece" : "offers.res.whole")}</span>
                                        {row.costMissing > 0 && <span dir="auto">{t("offers.res.noCost", { n: row.costMissing })}</span>}
                                    </p>
                                </div>
                            )}
                            {row.saved !== null && (
                                <div className={cn(CARD, "flex flex-col gap-3 p-5")}>
                                    <p className="text-left text-sm font-bold text-muted">{t("offers.res.d.saved")}</p>
                                    <MoneyFigure amount={row.saved} className="text-[26px] font-black leading-none tracking-[-0.03em] text-foreground" />
                                </div>
                            )}
                        </div>
                    )}

                    {path && (
                        <div className={cn(CARD, "flex flex-col gap-3 p-5")} data-testid="offer-result-path">
                            <p className="text-left text-xs font-semibold text-muted">{t("offers.res.d.funnel")}</p>
                            {path.map((s) => (
                                <div key={s.key} className="grid grid-cols-[72px_minmax(0,1fr)_56px] items-center gap-3 text-sm font-semibold">
                                    <span className="text-left text-foreground">{s.label}</span>
                                    <span className="h-3 overflow-hidden rounded-full bg-[var(--background-soft)]">
                                        <span className="block h-full rounded-full bg-[var(--ink)] dark:bg-[#EFFF00]" style={{ width: `${Math.min(100, (s.n / path[0].n) * 100)}%` }} />
                                    </span>
                                    <span className="text-right text-base font-black tabular-nums text-foreground">{s.n.toLocaleString("en-US")}</span>
                                </div>
                            ))}
                        </div>
                    )}

                    <div className={cn(CARD, "flex flex-col gap-5 p-5")}>
                        <OutcomeBar counts={row} className="h-3" />
                        <dl className="grid grid-cols-4 gap-2">
                            {OUTCOMES.map((o) => {
                                const Icon = OUTCOME_LOOK[o].icon;
                                return (
                                    <div key={o} className="flex flex-col gap-1">
                                        <dt className={cn("flex items-center gap-1 text-xs font-bold", OUTCOME_LOOK[o].ink)}>
                                            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                                            {t(`offers.res.o.${o}`)}
                                        </dt>
                                        <dd className="text-2xl font-black tabular-nums text-foreground">{row[o].toLocaleString("en-US")}</dd>
                                    </div>
                                );
                            })}
                        </dl>
                        {row.orders > 0 && <DayBars bars={bars} label={t(weekly ? "offers.res.week" : "offers.res.day")} height={56} />}
                    </div>

                    <section className={cn(CARD, "flex flex-col p-2")}>
                        <div className="flex items-baseline justify-between px-3 pb-2 pt-3">
                            <h3 className="text-left text-sm font-black text-foreground">{t("offers.res.d.orders")}</h3>
                            {row.orders > MOST_ORDERS && <span className="text-xs font-semibold text-muted">{t("offers.res.d.last100")}</span>}
                        </div>
                        {detail.isPending ? (
                            <div className="m-3 h-32 animate-pulse rounded-2xl bg-[var(--background-soft)]" />
                        ) : detail.isError ? (
                            <div className="flex items-center justify-between gap-3 p-3 text-sm text-muted" role="alert">
                                {t("offers.res.loadFailed")}
                                <button type="button" onClick={() => detail.refetch()} className="font-bold text-foreground underline">
                                    {t("offers.res.retry")}
                                </button>
                            </div>
                        ) : detail.data.orders.length === 0 ? (
                            <p className="p-3 text-left text-sm text-muted">{t("offers.res.d.noOrders")}</p>
                        ) : (
                            detail.data.orders.map((o) => <OrderLine key={o.id} order={o} />)
                        )}
                    </section>
                </div>

                {href && (
                    <footer className="border-t border-[var(--card-border)] bg-[var(--card-bg)] p-4">
                        <Link href={href} className={cn(QUIET_BTN, "w-full")}>
                            {t("offers.res.d.open")}
                            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                    </footer>
                )}
            </DialogWindowContent>
        </Dialog>
    );
}

function OrderLine({ order }: { order: ResultOrder }) {
    const { t } = useLanguage();
    const label = useStatusLabel();
    return (
        <Link href={`/orders?order=${order.id}`} className="flex items-center gap-3 rounded-2xl px-3 py-2.5 hover:bg-[var(--background-soft)]" data-testid={`offer-result-order-${order.id}`}>
            <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--background-soft)]", OUTCOME_LOOK[order.outcome].ink)}>
                <OrderStatusIcon status={order.status} className="h-4 w-4" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-left text-sm font-bold text-foreground" dir="auto">
                    {order.customer_name?.trim() || t("offers.res.d.noName")}
                </span>
                <span className="flex gap-2 text-xs font-semibold tabular-nums text-muted">
                    {order.order_id && <span>{order.order_id}</span>}
                    <span>{shortDay(baghdadDay(order.created_at))}</span>
                </span>
            </span>
            <span className="flex shrink-0 flex-col items-end">
                {order.kept !== null && <MoneyFigure amount={order.kept} className="text-sm font-black" />}
                <span className={cn("text-xs font-semibold", OUTCOME_LOOK[order.outcome].ink)}>{label(order.status)}</span>
            </span>
        </Link>
    );
}
