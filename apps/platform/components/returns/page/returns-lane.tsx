"use client";

import type { ReactNode } from "react";
import { PackageCheck } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { ageTone, type LaneParcel } from "@/lib/returns/lanes";
import { primeReasonNote } from "@/lib/prime/track";
import { primeReasonText } from "@/lib/prime/when";
import { cn } from "@/lib/utils";

const AGE_STYLE = {
    late: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
    slow: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
    fresh: "bg-foreground/5 text-muted",
} as const;

/** One lane of the returns page: a head, an optional top part, and the parcels with a tick box and «وصل». */
export function ReturnsLane({
    title, hint, icon, parcels, ticked, onTick, onArrived, top, footer, empty, count, state = "ready", ticking = true,
}: {
    title: string;
    hint?: string;
    icon: ReactNode;
    parcels: readonly LaneParcel[];
    ticked: ReadonlySet<string>;
    onTick: (orderId: string) => void;
    onArrived: (orderNumber: string) => void;
    /** Shown above the parcels, e.g. the ones already collected in Prime's app. */
    top?: ReactNode;
    footer?: ReactNode;
    empty: string;
    count?: number;
    /** Only a lane that has been read may say it is empty or count its parcels. */
    state?: "ready" | "loading" | "failed";
    /** On a phone the tick boxes come only when someone wants many at once. */
    ticking?: boolean;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <section className="flex min-h-0 flex-col rounded-2xl border border-(--card-border) bg-white max-md:border-0 max-md:bg-transparent dark:bg-white/[0.03] max-md:dark:bg-transparent">
            <header dir={dir} className="flex items-center gap-2 border-b border-(--card-border) px-4 py-3 text-start">
                {icon}
                <h2 className="min-w-0 flex-1 truncate text-sm font-bold text-foreground">{title}</h2>
                <span className="rounded-full bg-foreground/10 px-2 text-xs font-bold tabular-nums text-foreground">{state === "ready" ? count ?? parcels.length : "–"}</span>
            </header>
            {hint && <p dir={dir} className="px-4 pt-2 text-start text-xs text-muted">{hint}</p>}
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3 max-md:px-0">
                {top}
                {state === "loading" && [0, 1, 2].map((i) => <div key={i} aria-hidden="true" className="h-[72px] shrink-0 animate-pulse rounded-xl bg-foreground/[0.05]" />)}
                {state === "failed" && <p className="py-8 text-center text-xs text-muted">{t("returnsPage.lane.notRead")}</p>}
                {state === "ready" && parcels.length === 0 && !top && <p className="py-8 text-center text-xs text-muted">{empty}</p>}
                {parcels.map((parcel) => {
                    const says = primeReasonText(primeReasonNote(parcel.view), t);
                    const isTicked = ticked.has(parcel.orderId);
                    const tone = ageTone(parcel.ageDays);
                    return (
                        <article
                            key={parcel.orderId}
                            data-lane-parcel={parcel.order.order_id}
                            className={cn(
                                "flex items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-colors max-md:rounded-[24px] max-md:bg-(--card-bg) max-md:px-4 max-md:py-3.5",
                                isTicked ? "border-foreground/40 bg-foreground/[0.04]" : "border-(--card-border) max-md:border-transparent",
                            )}
                        >
                            <input
                                type="checkbox"
                                checked={isTicked}
                                onChange={() => onTick(parcel.orderId)}
                                aria-label={t("returnsPage.tick", { order: parcel.order.order_id })}
                                className={cn("h-4 w-4 shrink-0 cursor-pointer accent-foreground", !ticking && "max-md:hidden")}
                            />
                            <div dir={dir} className="min-w-0 flex-1 text-start">
                                <div className="flex min-w-0 items-center gap-1.5">
                                    <b className="truncate text-sm text-foreground">{parcel.order.customer_name || parcel.order.order_id}</b>
                                    <span className={cn("shrink-0 rounded-full px-1.5 text-[11px] font-semibold tabular-nums", AGE_STYLE[tone])}>
                                        {parcel.ageDays === 0 ? t("returnsPage.age.today") : t("returnsPage.age.days", { count: parcel.ageDays })}
                                    </span>
                                </div>
                                <div className="truncate text-xs text-muted">
                                    #{parcel.order.order_id}{parcel.order.city && <> · {parcel.order.city}</>}
                                </div>
                                {says && <div className="truncate text-xs font-semibold text-[#8F1D13] dark:text-rose-300">{says}</div>}
                            </div>
                            <button
                                type="button"
                                onClick={() => onArrived(parcel.order.order_id)}
                                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-orange-500 px-3 text-xs font-bold text-white transition-colors hover:bg-orange-600 max-md:bg-foreground max-md:text-background"
                            >
                                <PackageCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                {t("intake.primeBack.arrived")}
                            </button>
                        </article>
                    );
                })}
                {footer}
            </div>
        </section>
    );
}
