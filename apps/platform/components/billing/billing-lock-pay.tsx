"use client";

import { useRouter } from "next/navigation";
import { Loader2, Wallet } from "lucide-react";
import { cn, formatIQD } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { usePayBillingLock, type BillingLock } from "@/hooks/use-billing-lock";
import { usePlayApp } from "@/hooks/use-play-app";
import { BILLING_PAY_PATH } from "@/lib/billing/lock-routes";

/**
 * The one action a locked shop needs: pay the month from the wallet when it
 * holds enough, otherwise open the pay form (a top-up that covers the month
 * unlocks the shop by itself). The lock screen has that form on it, so there
 * this is only the wallet's button. Staff who are not the shop's admin are told who can.
 * Nothing in Google Play's copy of the app, which never pays (hooks/use-play-app.ts).
 */
export function BillingLockPay({ lock, compact = false }: { lock: BillingLock; compact?: boolean }) {
    const { t } = useLanguage();
    const router = useRouter();
    const pay = usePayBillingLock();
    const playApp = usePlayApp();

    if (playApp) return null;
    if (!lock.can_pay) {
        return <p className={cn("text-xs", compact ? "opacity-90" : "text-muted-foreground")}><bdi>{t("billing.lock.askOwner")}</bdi></p>;
    }

    const canCover = lock.balance_iqd !== null && lock.balance_iqd >= lock.price_iqd;
    const base = compact
        ? "px-3 py-1 rounded-lg text-xs font-semibold"
        : "h-14 w-full rounded-full text-lg font-bold";

    if (!canCover) {
        return (
            <button
                type="button"
                onClick={() => router.push(BILLING_PAY_PATH)}
                className={cn(base, "inline-flex items-center justify-center gap-2 bg-foreground text-background hover:opacity-90 transition-opacity")}
            >
                <Wallet className="w-4 h-4" />
                {t("billing.lock.topUp")}
            </button>
        );
    }

    return (
        <button
            type="button"
            disabled={pay.isPending}
            onClick={() =>
                pay.mutate(undefined, {
                    // Paid: BillingLockGate says the shop is open, however it was paid.
                    onSuccess: (unlocked) => {
                        if (!unlocked) toast({ title: t("billing.lock.payFailed"), variant: "error" });
                    },
                    onError: () => toast({ title: t("billing.lock.payError"), variant: "error" }),
                })
            }
            className={cn(base, "inline-flex items-center justify-center gap-2 disabled:opacity-60", compact ? "bg-foreground text-background hover:opacity-90" : "bg-[#E5243B] text-white hover:brightness-110")}
        >
            {pay.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wallet className="w-4 h-4" />}
            <bdi>{t("billing.lock.payFromWallet", { amount: formatIQD(lock.price_iqd) })}</bdi>
        </button>
    );
}

/** The lock title's key: unpaid month, ended trial, or (Fermi B5) a trial withheld because the shop matched an earlier store. */
export function billingLockTitleKey(lock: Pick<BillingLock, "reason" | "previous_store">): string {
    if (lock.reason === "unpaid") return "billing.lock.titleUnpaid";
    return lock.previous_store ? "billing.lock.titlePreviousStore" : "billing.lock.titleTrial";
}

/**
 * The lock line: why, and how many orders are left: of the store when a month
 * is unpaid, of the store and typed in by hand once a trial has ended.
 * `asks` false leaves the payment out: in Google Play's copy of the app, and
 * for a shop whose receipt is already being checked.
 */
export function billingLockMessage(
    t: (key: string, vars?: Record<string, string | number>) => string,
    lock: BillingLock,
    asks: boolean,
): { title: string; body: string } {
    const title = t(billingLockTitleKey(lock));
    const left = lock.orders_left ?? 0;
    if (lock.reason === "trial_ended") {
        const body = asks
            ? left > 0 ? t("billing.lock.trialOrdersLeft", { count: left }) : t("billing.lock.trialPaused")
            : left > 0 ? t("androidApp.play.trialOrdersLeft", { count: left }) : t("androidApp.play.trialPaused");
        return { title, body };
    }
    const body = asks
        ? left > 0 ? t("billing.lock.ordersLeft", { count: left }) : t("billing.lock.paused")
        : left > 0 ? t("androidApp.play.lockOrdersLeft", { count: left }) : t("androidApp.play.lockPaused");
    return { title, body };
}

/** What still works while locked: new orders are counted once a trial has ended. */
export function billingLockStillOpenKey(lock: Pick<BillingLock, "reason">): string {
    return lock.reason === "trial_ended" ? "billing.lock.trialStillOpen" : "billing.lock.stillOpen";
}
