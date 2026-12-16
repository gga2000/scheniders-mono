"use client";

import { CircleCheck, MessageCircle, Phone, SquarePen } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn, formatIQD } from "@/lib/utils";
import { EXAMPLE_ORDERS, PRODUCT_ICONS, STATUS_TONE, TILES, type ExampleOrder, type ExampleStatus } from "./example-data";

function StatusChip({ status, className }: { status: ExampleStatus; className?: string }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <span dir={dir} className={cn("rounded-full px-3 py-1 text-[13px] font-bold", STATUS_TONE[status].chip, className)}>
            {t(`ex.status.${status}`)}
        </span>
    );
}

function Row({ order, first, second }: { order: ExampleOrder; first: boolean; second: boolean }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const Icon = PRODUCT_ICONS[order.product];
    return (
        <div className={cn("relative flex items-stretch gap-4 overflow-hidden rounded-2xl bg-[var(--card-bg)] py-3 pl-6 pr-3", first && "fr-drop")}>
            <span className={cn("absolute inset-y-0 left-0 w-1.5", STATUS_TONE[order.status].edge)} />
            <div className="grid w-[190px] shrink-0 content-center justify-items-start gap-1.5">
                <span dir={dir} className="text-base font-bold text-foreground">{t(`ex.person.${order.n}`)}</span>
                <span className="flex items-center gap-1.5">
                    <span className="rounded-lg bg-[var(--background)] px-2 py-0.5 text-xs font-bold tabular-nums text-foreground">{order.id}</span>
                    {second ? (
                        // The order that confirms itself while they watch.
                        <span className="relative">
                            <StatusChip status="new" className="fr-swap-a" />
                            <StatusChip status="confirmed" className="fr-swap-b absolute inset-y-0 left-0 whitespace-nowrap" />
                        </span>
                    ) : (
                        <StatusChip status={order.status} />
                    )}
                </span>
            </div>
            <span className="w-px shrink-0 bg-[var(--card-border)]" />
            <div className="grid min-w-0 flex-1 content-center gap-1.5">
                <span className="flex items-center gap-2">
                    <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-xl", TILES[order.n - 1])}><Icon className="h-6 w-6 text-white/90" strokeWidth={1.75} /></span>
                    <span dir={dir} className="truncate rounded-lg bg-[var(--background)] px-2 py-1 text-sm font-semibold text-foreground">
                        {t(`ex.product.${order.product}`)}
                    </span>
                    <span className="text-xs font-bold tabular-nums text-muted-foreground">×1</span>
                </span>
                <span className="flex items-center gap-1.5 text-sm tabular-nums text-muted-foreground">
                    <Phone className="h-3.5 w-3.5" />
                    0770 ••• ••{order.n}{order.product}
                </span>
            </div>
            <span className="hidden w-px shrink-0 bg-[var(--card-border)] xl:block" />
            <div className="hidden w-[150px] shrink-0 content-center justify-items-end gap-0.5 xl:grid">
                <span dir={dir} className="text-base font-bold text-foreground">{t(`ex.city.${order.n}`)}</span>
                <span dir={dir} className="text-sm text-muted-foreground">{t(`ex.area.${order.n}`)}</span>
            </div>
            <div className="grid w-[130px] shrink-0 content-center justify-items-end">
                <span className="text-xl font-extrabold tabular-nums text-foreground">{formatIQD(order.price)}</span>
            </div>
            <span className="w-px shrink-0 bg-[var(--card-border)]" />
            <div className="flex shrink-0 items-center gap-1.5 self-center rounded-2xl bg-[var(--background)] p-1.5">
                <span className="grid h-10 w-12 place-items-center rounded-xl bg-neutral-900 text-white"><MessageCircle className="h-4 w-4" /></span>
                <span className="grid h-10 w-10 place-items-center text-foreground"><SquarePen className="h-4 w-4" /></span>
                <span className="grid h-10 w-12 place-items-center rounded-xl bg-emerald-100 text-emerald-700"><CircleCheck className="h-4 w-4" /></span>
            </div>
        </div>
    );
}

/**
 * The Orders page as it looks when a shop is running: rows shaped like the
 * real order card, a new order dropping in and one confirming itself.
 * Pictures only: nothing here can be clicked, counted or saved.
 */
export function ExampleOrders({ count = 5 }: { count?: number }) {
    return (
        <div className="pointer-events-none grid select-none gap-2.5" aria-hidden="true" data-testid="example-orders">
            {EXAMPLE_ORDERS.slice(0, count).map((order, i) => (
                <Row key={order.id} order={order} first={i === 0} second={i === 1} />
            ))}
        </div>
    );
}
