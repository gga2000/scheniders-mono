"use client";

import { useState } from "react";
import { Loader2, Lock, Store, Wallet, type LucideIcon } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@scheniders/ui/dialog";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import { RENEWAL_STOP_REASONS, type RenewalStopReason } from "@/hooks/use-shop-renewal";

/**
 * Before a shop stops its monthly renewal: what happens on the last day and
 * after it. Why it stops is one tap for our team's call, and never holds the
 * shop back: it may stop without saying.
 */
export function RenewalStopDialog({
    open,
    date,
    ordersAfter,
    saving,
    onStop,
    onClose,
}: {
    open: boolean;
    /** The last paid day, as the shop reads it. */
    date: string;
    ordersAfter: number;
    saving: boolean;
    onStop: (reason: RenewalStopReason | null) => void;
    onClose: () => void;
}) {
    return (
        <Dialog open={open} onOpenChange={(next) => !next && !saving && onClose()}>
            <DialogContent className="renewal-stop-dialog md:max-w-lg" data-testid="renewal-dialog">
                {/* Mounted with the window, so a reason picked last time is not picked now. */}
                <RenewalStopForm date={date} ordersAfter={ordersAfter} saving={saving} onStop={onStop} onClose={onClose} />
            </DialogContent>
        </Dialog>
    );
}

function RenewalStopForm({
    date,
    ordersAfter,
    saving,
    onStop,
    onClose,
}: {
    date: string;
    ordersAfter: number;
    saving: boolean;
    onStop: (reason: RenewalStopReason | null) => void;
    onClose: () => void;
}) {
    const { t } = useLanguage();
    const [reason, setReason] = useState<RenewalStopReason | null>(null);

    return (
        <>
            <DialogHeader className="mb-4 pe-10 pt-2 text-start">
                <DialogTitle className="text-xl leading-tight">{t("billing.renewal.askTitle")}</DialogTitle>
                <DialogDescription className="sr-only">{t("billing.renewal.until", { date })}</DialogDescription>
            </DialogHeader>

            <ul className="space-y-2.5 rounded-xl border border-(--card-border) bg-muted/20 p-4">
                <Fact icon={Store}>{t("billing.renewal.until", { date })}</Fact>
                <Fact icon={Lock}>{t("billing.renewal.after", { count: ordersAfter })}</Fact>
                <Fact icon={Wallet}>{t("billing.renewal.noCharge")}</Fact>
            </ul>

            <p className="mt-5 text-sm font-semibold text-foreground">{t("billing.renewal.why")}</p>
            <div className="mt-2.5 flex max-w-[26rem] flex-wrap gap-2" role="group" aria-label={t("billing.renewal.why")}>
                {RENEWAL_STOP_REASONS.map((key) => (
                    <button
                        key={key}
                        type="button"
                        aria-pressed={reason === key}
                        onClick={() => setReason(reason === key ? null : key)}
                        className={cn(
                            "rounded-full border px-4 py-2 text-sm font-medium transition-colors",
                            reason === key
                                ? "border-foreground bg-foreground text-background"
                                : "border-(--card-border) text-foreground hover:bg-muted/40",
                        )}
                    >
                        {t(`billing.renewal.reason.${key}`)}
                    </button>
                ))}
            </div>
            <p className="mt-3 text-[13px] leading-relaxed text-pretty text-muted-foreground">
                <bdi>{t("billing.renewal.weCall")}</bdi>
            </p>

            <div className="mt-6 flex gap-2 pb-2">
                <button
                    type="button"
                    onClick={onClose}
                    disabled={saving}
                    className="flex-1 rounded-xl bg-foreground py-3 text-sm font-semibold text-background transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                    {t("billing.renewal.keep")}
                </button>
                <button
                    type="button"
                    onClick={() => onStop(reason)}
                    disabled={saving}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-(--card-border) py-3 text-sm font-semibold text-foreground transition-colors hover:bg-muted/40 disabled:opacity-50"
                    data-testid="renewal-stop"
                >
                    {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                    {t("billing.renewal.stop")}
                </button>
            </div>
        </>
    );
}

/** One thing that happens, with its icon. */
function Fact({ icon: Icon, children }: { icon: LucideIcon; children: string }) {
    return (
        <li className="flex items-start gap-3 text-sm leading-relaxed text-foreground">
            <Icon className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="min-w-0 text-pretty">
                <bdi>{children}</bdi>
            </span>
        </li>
    );
}
