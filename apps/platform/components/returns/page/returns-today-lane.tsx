"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight, Copy, Inbox, Loader2, RotateCcw, ScanLine } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import type { ScannedReturn } from "@/hooks/use-returns-session";
import type { PrimeOpenReturn } from "@/hooks/use-prime-open-returns";
import { formatTime } from "@/lib/order-format-utils";
import { dayTotals, type TodayReturn } from "@/lib/returns/today";
import type { ReturnDestination } from "@/lib/returns/process-return";
import { cn } from "@/lib/utils";

const DEST_CHIP: Record<ReturnDestination, { key: string; style: string }> = {
    restock: { key: "returnsPage.day.shelf", style: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300" },
    open_box: { key: "returnsPage.day.openBox", style: "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300" },
    write_off: { key: "returnsPage.day.damaged", style: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" },
};

/**
 * The third lane: parcels scanned that still need a look, every return taken
 * in today with its own undo (board idea b4), the day card (c4), and the
 * returns Prime still lists as open after the desk took them in.
 */
export function ReturnsTodayLane({
    look, onLook, today, todayLoading, todayFailed, onRetryToday, onUndo, undoingId, showDayCard, stillOpen, unpacking,
}: {
    look: readonly ScannedReturn[];
    onLook: (key: string) => void;
    today: readonly TodayReturn[];
    todayLoading: boolean;
    todayFailed: boolean;
    onRetryToday: () => void;
    onUndo: (entry: TodayReturn) => void;
    undoingId: string | null;
    showDayCard: boolean;
    stillOpen: readonly PrimeOpenReturn[];
    /** The parcel just taken in, shown over the bottom of the lane for a moment. */
    unpacking?: ReactNode;
}) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const [openShown, setOpenShown] = useState(false);
    const totals = dayTotals(today);

    const copyNumbers = () => {
        const numbers = stillOpen.map((r) => r.orderNumber);
        navigator.clipboard.writeText(numbers.join("\n")).then(
            () => toast.success(t("intake.primeBack.copied", { count: numbers.length })),
            () => toast.error(t("intake.primeBack.copyFailed")),
        );
    };

    return (
        <section className="relative flex min-h-0 flex-col rounded-2xl border border-(--card-border) bg-white dark:bg-white/[0.03]">
            <header dir={dir} className="flex items-center gap-2 border-b border-(--card-border) px-4 py-3 text-start">
                <Inbox className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                <h2 className="min-w-0 flex-1 truncate text-sm font-bold text-foreground">{t("returnsPage.lane.today")}</h2>
                <span className="rounded-full bg-foreground/10 px-2 text-xs font-bold tabular-nums text-foreground">{todayLoading || todayFailed ? "–" : today.length}</span>
            </header>
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
                {look.length > 0 && (
                    <div data-today-group="look" className="flex flex-col gap-1.5">
                        <h3 dir={dir} className="text-start text-xs font-bold text-amber-700 dark:text-amber-300">{t("returnsPage.look")} · {look.length}</h3>
                        {look.map((item) => (
                            <button
                                key={item.key}
                                type="button"
                                onClick={() => onLook(item.key)}
                                className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-start transition-colors hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/10"
                            >
                                <ScanLine className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                                <span dir={dir} className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
                                    #{item.orderId} · {item.order ? item.order.customer_name : t("intake.cockpit.notFound")}
                                </span>
                            </button>
                        ))}
                    </div>
                )}

                {todayLoading ? (
                    <div className="flex justify-center py-6"><Loader2 className="h-4 w-4 animate-spin text-muted" aria-hidden="true" /></div>
                ) : todayFailed ? (
                    <div role="alert" className="flex flex-col items-center gap-2 py-8 text-xs text-muted">
                        {t("returnsPage.todayFailed")}
                        <button type="button" onClick={onRetryToday} className="h-8 rounded-full border border-(--card-border) px-3 font-semibold text-foreground hover:bg-foreground/5">{t("orders.ui.tryAgain")}</button>
                    </div>
                ) : today.length === 0 ? (
                    look.length === 0 && <p className="py-8 text-center text-xs text-muted">{t("returnsPage.todayNone")}</p>
                ) : (
                    <ol data-today-group="taken-in" className="flex flex-col divide-y divide-(--card-border) rounded-xl border border-(--card-border)">
                        {today.map((entry) => (
                            <li key={entry.orderId} data-today-row={entry.orderNumber} className="flex items-center gap-2 px-3 py-2">
                                <div dir={dir} className="min-w-0 flex-1 text-start">
                                    <div className="truncate text-sm font-semibold text-foreground">{entry.customerName || entry.orderNumber}</div>
                                    <div className="flex flex-wrap items-center gap-1 text-xs text-muted">
                                        <span>#{entry.orderNumber} · {formatTime(entry.at, language)}</span>
                                        {entry.dests.map((d) => (
                                            <span key={d} className={cn("rounded-full px-1.5 text-[11px] font-semibold", DEST_CHIP[d].style)}>{t(DEST_CHIP[d].key)}</span>
                                        ))}
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => onUndo(entry)}
                                    disabled={undoingId !== null}
                                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-(--card-border) px-3 text-xs font-semibold text-foreground transition-colors hover:bg-black/5 disabled:opacity-50"
                                >
                                    {undoingId === entry.orderId
                                        ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                        : <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                                    {t("returnsPage.undo")}
                                </button>
                            </li>
                        ))}
                    </ol>
                )}

                {showDayCard && today.length > 0 && (
                    <div data-day-card className="rounded-xl bg-[var(--ink)] p-3 text-white dark:ring-1 dark:ring-white/10">
                        <div dir={dir} className="mb-2 text-start text-xs font-bold text-white/70">{t("returnsPage.day.title")}</div>
                        <div className="grid grid-cols-4 gap-2 text-center">
                            {([
                                ["returnsPage.day.parcels", totals.parcels],
                                ["returnsPage.day.shelf", totals.restock],
                                ["returnsPage.day.openBox", totals.open_box],
                                ["returnsPage.day.damaged", totals.write_off],
                            ] as const).map(([key, n]) => (
                                <div key={key} className="rounded-lg bg-white/10 px-1 py-2">
                                    <div className="text-lg font-extrabold tabular-nums">{n}</div>
                                    <div className="text-[11px] text-white/70">{t(key)}</div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {stillOpen.length > 0 && (
                    <div data-today-group="still-open" className="flex flex-col gap-1.5 border-t border-(--card-border) pt-3">
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                dir={dir}
                                onClick={() => setOpenShown((s) => !s)}
                                aria-expanded={openShown}
                                className="flex min-w-0 flex-1 items-center gap-1.5 text-start text-xs font-bold text-foreground"
                            >
                                {openShown ? <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />}
                                <span className="truncate">{t("intake.primeBack.stillOpen")}</span>
                                <span className="rounded-full bg-foreground/10 px-1.5 tabular-nums">{stillOpen.length}</span>
                            </button>
                            <button
                                type="button"
                                onClick={copyNumbers}
                                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full border border-(--card-border) px-2.5 text-[11px] font-semibold text-foreground hover:bg-black/5"
                            >
                                <Copy className="h-3 w-3" aria-hidden="true" />
                                {t("intake.primeBack.copyNumbers")}
                            </button>
                        </div>
                        <p dir={dir} className="text-start text-[11px] text-muted">{t("intake.primeBack.stillOpenHint")}</p>
                        {openShown && (
                            <ol className="flex flex-col gap-0.5 text-xs text-muted">
                                {stillOpen.map((row) => (
                                    <li key={row.orderId} dir={dir} className="truncate text-start">#{row.orderNumber} · {row.customerName}</li>
                                ))}
                            </ol>
                        )}
                    </div>
                )}
            </div>
            {unpacking}
        </section>
    );
}
