"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@scheniders/ui/dialog";
import { Switch } from "@scheniders/ui/switch";
import { cn, formatIQD } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { RENEWAL_STOP_REASONS, useSetRenewal, type RenewalStopReason } from "@/hooks/use-shop-renewal";
import { formatBillingDate } from "./billing-format";

/**
 * The shop's own monthly renewal, on or off (set_shop_renewal). Turning it off
 * says what happens on the last day and asks what was missing, because our
 * team calls about it; turning it on needs only the switch.
 */
export function RenewalSwitch({ on, amount, periodEnd }: { on: boolean; amount: number; periodEnd: string }) {
    const { t, language } = useLanguage();
    const [asking, setAsking] = useState(false);
    const [reason, setReason] = useState<RenewalStopReason | null>(null);
    const save = useSetRenewal();
    const date = formatBillingDate(periodEnd, language);

    const close = () => {
        setAsking(false);
        setReason(null);
    };
    const send = (next: { on: true } | { on: false; reason: RenewalStopReason }) =>
        save.mutate(next, {
            onSuccess: (result) => {
                if (!result.success) {
                    toast({ title: t("billing.renewal.error"), variant: "error" });
                    return;
                }
                toast({ title: next.on ? t("billing.renewal.doneOn", { date }) : t("billing.renewal.doneOff", { date }), variant: "success" });
                close();
            },
            onError: () => toast({ title: t("billing.renewal.error"), variant: "error" }),
        });

    return (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-(--card-border) bg-muted/20 p-4" data-testid="renewal-switch">
            <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">{t("billing.renewal.title")}</p>
                <p className="text-xs text-muted-foreground">
                    <bdi>{on ? t("billing.renewal.on", { amount: formatIQD(amount), date }) : t("billing.renewal.off", { date })}</bdi>
                </p>
            </div>
            <Switch
                checked={on}
                disabled={save.isPending}
                aria-label={t("billing.renewal.title")}
                onCheckedChange={(next) => (next ? send({ on: true }) : setAsking(true))}
            />

            <Dialog open={asking} onOpenChange={(open) => !open && !save.isPending && close()}>
                <DialogContent className="max-w-md" data-testid="renewal-dialog">
                    <DialogHeader>
                        <DialogTitle>{t("billing.renewal.askTitle")}</DialogTitle>
                        <DialogDescription>
                            <bdi>{t("billing.renewal.askNote", { date })}</bdi>
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-3 py-2">
                        <p className="text-sm font-semibold text-foreground">{t("billing.renewal.why")}</p>
                        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("billing.renewal.why")}>
                            {RENEWAL_STOP_REASONS.map((key) => (
                                <button
                                    key={key}
                                    type="button"
                                    role="radio"
                                    aria-checked={reason === key}
                                    onClick={() => setReason(key)}
                                    className={cn(
                                        "rounded-full border px-3.5 py-2 text-sm font-medium transition-colors",
                                        reason === key
                                            ? "border-foreground bg-foreground text-background"
                                            : "border-(--card-border) text-foreground hover:bg-muted/40",
                                    )}
                                >
                                    {t(`billing.renewal.reason.${key}`)}
                                </button>
                            ))}
                        </div>
                        <p className="text-xs text-muted-foreground"><bdi>{t("billing.renewal.weCall")}</bdi></p>
                    </div>
                    <div className="mt-2 flex gap-2">
                        <button
                            type="button"
                            onClick={close}
                            disabled={save.isPending}
                            className="flex-1 rounded-xl bg-foreground py-2.5 text-sm font-semibold text-background transition-opacity hover:opacity-90 disabled:opacity-50"
                        >
                            {t("billing.renewal.keep")}
                        </button>
                        <button
                            type="button"
                            onClick={() => reason && send({ on: false, reason })}
                            disabled={!reason || save.isPending}
                            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-(--card-border) py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted/40 disabled:opacity-50"
                            data-testid="renewal-stop"
                        >
                            {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                            {t("billing.renewal.stop")}
                        </button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
