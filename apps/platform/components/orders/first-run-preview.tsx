"use client";

import { CheckCircle2, MessageCircle, Plus, Printer, Truck, Wallet, type LucideIcon } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/**
 * Example rows only: plain text drawn on the page, never orders. They are
 * not in any query, count or export, so they cannot reach a merchant's
 * numbers; the first real order replaces this whole block.
 */
const EXAMPLES: readonly { id: string; tone: string; icon: LucideIcon; price: number }[] = [
    { id: "confirmed", tone: "bg-emerald-50 text-emerald-700", icon: MessageCircle, price: 35000 },
    { id: "courier", tone: "bg-blue-50 text-blue-700", icon: Truck, price: 59500 },
    { id: "delivered", tone: "bg-teal-50 text-teal-700", icon: CheckCircle2, price: 42000 },
];

const GAINS: readonly { id: string; icon: LucideIcon }[] = [
    { id: "confirm", icon: MessageCircle },
    { id: "print", icon: Printer },
    { id: "money", icon: Wallet },
];

/**
 * A shop with no order yet sees what this page becomes, not an empty box
 * (Ali, 16 Dec: show the page as it looks when the shop is running). Three
 * example orders, stamped as examples, with what Fermi does for each.
 */
export function OrdersFirstRunPreview({ onNewOrder }: { onNewOrder: () => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const price = new Intl.NumberFormat("en-US");

    return (
        <div className="grid gap-4 px-2 py-6 lg:grid-cols-[minmax(0,1fr)_340px]" data-testid="orders-first-run-preview" data-empty-state="no-orders">
            <div className="grid content-start gap-2" aria-hidden="true">
                <span dir={dir} className="justify-self-start rounded-lg border border-dashed border-neutral-400 px-2 py-0.5 text-[11px] font-bold text-muted-foreground">
                    {t("orders.firstRun.stamp")}
                </span>
                {EXAMPLES.map((row) => {
                    const Icon = row.icon;
                    return (
                        <div key={row.id} className="flex select-none items-center gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3 opacity-80">
                            <span className="h-9 w-9 shrink-0 rounded-full bg-[var(--background)]" />
                            <span className="grid min-w-0 flex-1 gap-0.5">
                                <span dir={dir} className="truncate text-left text-sm font-bold">{t(`orders.firstRun.row.${row.id}.who`)}</span>
                                <span dir={dir} className="truncate text-left text-xs text-muted-foreground">
                                    {t(`orders.firstRun.row.${row.id}.what`)} · {price.format(row.price)} {t("orders.firstRun.iqd")}
                                </span>
                            </span>
                            <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold", row.tone)}>
                                <Icon className="h-3.5 w-3.5" />
                                <span dir={dir}>{t(`orders.firstRun.row.${row.id}.status`)}</span>
                            </span>
                        </div>
                    );
                })}
            </div>

            <div className="grid content-start gap-3 rounded-2xl bg-neutral-900 p-4 text-white">
                <h3 dir={dir} className="text-left text-base font-bold">{t("orders.firstRun.title")}</h3>
                <p dir={dir} className="text-left text-[13px] text-neutral-300">{t("orders.firstRun.body")}</p>
                <ul className="grid gap-1.5">
                    {GAINS.map((gain) => {
                        const Icon = gain.icon;
                        return (
                            <li key={gain.id} className="flex items-center gap-2 rounded-lg bg-white/10 px-2.5 py-2 text-[13px] font-semibold">
                                <Icon className="h-4 w-4 shrink-0 text-[var(--nav-accent)]" aria-hidden="true" />
                                <span dir={dir} className="flex-1 text-left">{t(`orders.firstRun.gain.${gain.id}`)}</span>
                            </li>
                        );
                    })}
                </ul>
                <button
                    type="button"
                    onClick={onNewOrder}
                    data-testid="orders-first-run-new"
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[var(--nav-accent)] px-4 text-sm font-bold text-neutral-900 hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span dir={dir}>{t("orders.firstRun.cta")}</span>
                </button>
                <p dir={dir} className="text-left text-xs text-neutral-400">{t("orders.firstRun.hint")}</p>
            </div>
        </div>
    );
}
