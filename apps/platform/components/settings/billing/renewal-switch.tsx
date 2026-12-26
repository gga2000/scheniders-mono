"use client";

import { useState } from "react";
import { CalendarClock, CalendarX2 } from "lucide-react";
import { Switch } from "@scheniders/ui/switch";
import { cn, formatIQD } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { useSetRenewal, type RenewalStopReason } from "@/hooks/use-shop-renewal";
import { formatBillingDate } from "./billing-format";
import { RenewalStopDialog } from "./renewal-stop-dialog";

/**
 * The shop's own monthly renewal, on or off (set_shop_renewal). Turning it off
 * asks in a window first (RenewalStopDialog); turning it on needs only the switch.
 */
export function RenewalSwitch({
    on,
    amount,
    periodEnd,
    ordersAfter,
}: {
    on: boolean;
    amount: number;
    periodEnd: string;
    /** Orders the store still takes once a month ends unpaid (billing_lock_status.allowance). */
    ordersAfter: number;
}) {
    const { t, language } = useLanguage();
    const [asking, setAsking] = useState(false);
    const save = useSetRenewal();
    const date = formatBillingDate(periodEnd, language);
    const Icon = on ? CalendarClock : CalendarX2;

    const send = (next: { on: true } | { on: false; reason: RenewalStopReason | null }) =>
        save.mutate(next, {
            onSuccess: (result) => {
                if (!result.success) {
                    toast({ title: t("billing.renewal.error"), variant: "error" });
                    return;
                }
                toast({ title: t(next.on ? "billing.renewal.doneOn" : "billing.renewal.doneOff", { date }), variant: "success" });
                setAsking(false);
            },
            onError: () => toast({ title: t("billing.renewal.error"), variant: "error" }),
        });

    return (
        <div
            className={cn(
                "flex items-center gap-3 rounded-xl border p-4 transition-colors",
                on ? "border-(--card-border) bg-muted/20" : "border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30",
            )}
            data-testid="renewal-switch"
        >
            <Icon className={cn("h-4 w-4 shrink-0", on ? "text-muted-foreground" : "text-amber-700 dark:text-amber-300")} aria-hidden="true" />
            <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-foreground">{t(on ? "billing.renewal.title" : "billing.renewal.titleOff")}</p>
                <p className={cn("mt-0.5 text-[13px] leading-relaxed text-pretty", on ? "text-muted-foreground" : "text-amber-900 dark:text-amber-200")}>
                    <bdi>{on ? t("billing.renewal.on", { amount: formatIQD(amount), date }) : t("billing.renewal.off", { date, count: ordersAfter })}</bdi>
                </p>
            </div>
            <Switch
                checked={on}
                disabled={save.isPending}
                aria-label={t("billing.renewal.title")}
                // Off, on the amber row, the shared pale track could not be seen. The knob's wide shadow fell outside the track.
                className="data-[state=unchecked]:bg-foreground/50 [&>span]:shadow-sm"
                onCheckedChange={(next) => (next ? send({ on: true }) : setAsking(true))}
            />
            <RenewalStopDialog
                open={asking}
                date={date}
                ordersAfter={ordersAfter}
                saving={save.isPending}
                onStop={(reason) => send({ on: false, reason })}
                onClose={() => setAsking(false)}
            />
        </div>
    );
}
