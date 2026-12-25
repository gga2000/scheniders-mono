"use client";

import { useState } from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { planName } from "@scheniders/shared/plans";
import { balooArabic, FERMI_DISPLAY } from "@/app/fonts/baloo";
import { cn, formatIQD } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { BillingLock } from "@/hooks/use-billing-lock";
import { usePlayApp } from "@/hooks/use-play-app";
import { followedTopup, suggestedTopup, useTopupAccepted, useWalletTopup } from "@/hooks/use-wallet-topup";
import { ContactSupportButton } from "@/components/support/contact-support-button";
import { PaymentTrack } from "@/components/settings/billing/payment-track";
import { TopupForm } from "@/components/settings/billing/topup-form";
import { BILLING_SETTINGS_PATH } from "@/lib/billing/lock-routes";
import { BillingLockPay, billingLockMessage, billingLockStillOpenKey, billingLockTitleKey } from "./billing-lock-pay";
import { TrialReportSlot } from "./trial-report-slot";

/**
 * What a billing-locked shop sees on a page it cannot use (handoff A1). First
 * what its trial brought it (Fermi B12 item 2), beside it the way to pay,
 * done here without leaving (Ali's vote, 24 Dec): the pay form, or where the
 * receipt it sent is. The sidebar stays, so orders and shipping are one click
 * away, and the support chat opens with the lock attached; nothing the shop
 * owns is hidden or deleted. Google Play's copy of the app shows the lock and
 * the plan with no way to pay or change plan.
 */
export function BillingLockScreen({ lock }: { lock: BillingLock }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const playApp = usePlayApp();
    const { requests, requestsLoading, paymentDetails } = useWalletTopup();
    useTopupAccepted(requests);
    const followed = followedTopup(requests);
    // A shop whose receipt is being checked has paid: the same line, without asking again.
    const asks = !playApp && followed?.outcome !== null;
    const { title, body } = billingLockMessage(t, lock, asks);
    const amount = formatIQD(lock.price_iqd);
    // A refused receipt, and the shop opened the form to send another.
    const [again, setAgain] = useState(false);
    const quiet = "inline-flex h-11 items-center justify-center rounded-full border border-(--card-border) px-5 text-sm font-semibold text-foreground hover:bg-muted/40";

    return (
        <div className={cn(balooArabic.variable, "flex min-h-[80vh] flex-wrap items-center justify-center gap-6 p-6")} data-testid="billing-lock-screen">
            <TrialReportSlot place="lock" lockReason={lock.reason} className="min-w-0 max-w-3xl flex-[1_1_560px]" />
            <div className="w-full max-w-lg rounded-[32px] border border-(--card-border) bg-(--card-bg) p-7 shadow-sm">
                <div className="flex items-start gap-4">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                        <Lock className="h-6 w-6" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                        <h2 dir={dir} className={cn(FERMI_DISPLAY, "text-left font-extrabold leading-tight text-foreground", lock.previous_store ? "text-xl" : "text-3xl")}>{title}</h2>
                        <p dir={dir} className="mt-1 text-left text-sm text-muted-foreground">{body}</p>
                        {lock.previous_store && (
                            <p dir={dir} className="mt-1 text-left text-sm text-muted-foreground" data-testid="billing-lock-previous-store">
                                {t(playApp ? "androidApp.play.previousStoreHelp" : "billing.lock.previousStoreHelp")}
                            </p>
                        )}
                    </div>
                </div>

                <div className="mb-3 mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                    <p dir={dir} className="text-left text-base font-bold tabular-nums text-foreground" data-testid="billing-lock-price">
                        {lock.plan
                            ? t("billing.lock.planPrice", { plan: planName(lock.plan, language), amount })
                            : t("billing.lock.price", { amount })}
                    </p>
                    {lock.can_pay && !playApp && (
                        <Link href={BILLING_SETTINGS_PATH} className="text-sm font-semibold text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                            {t("billing.lock.changePlan")}
                        </Link>
                    )}
                </div>
                {!playApp && (!lock.can_pay || (lock.balance_iqd ?? 0) >= lock.price_iqd ? (
                    <BillingLockPay lock={lock} />
                ) : requestsLoading ? (
                    // Known in a moment: no form that turns into the line right after.
                    <div className="h-52" />
                ) : followed && !again ? (
                    <PaymentTrack request={followed} opensShop details={paymentDetails} onSendAgain={() => setAgain(true)} />
                ) : (
                    <TopupForm suggestion={suggestedTopup(lock.price_iqd, lock.balance_iqd ?? 0)} onSent={() => setAgain(false)} />
                ))}

                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-(--card-border) pt-5">
                    <Link href="/orders" className={quiet}>{t("billing.lock.goToOrders")}</Link>
                    <ContactSupportButton className="h-11 px-5" errorCode={billingLockTitleKey(lock)} errorMessage={`${title} ${body}`} />
                </div>
                <p dir={dir} className="mt-3 text-left text-xs text-muted-foreground">{t(billingLockStillOpenKey(lock))}</p>
            </div>
        </div>
    );
}
