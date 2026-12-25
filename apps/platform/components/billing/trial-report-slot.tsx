"use client";

import { useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { useAuth } from "@/hooks/use-auth";
import { useTenant } from "@/hooks/use-tenant";
import { usePlayApp } from "@/hooks/use-play-app";
import { useTrialReport } from "@/hooks/use-trial-report";
import { useBillingLock, type BillingLock } from "@/hooks/use-billing-lock";
import { useFinancialVisibility } from "@/components/providers/financial-visibility-provider";
import { isBillingExempt } from "@/lib/billing-exempt";
import { trialReportMayShow, trialReportShows, type TrialReportPlace } from "@/lib/billing/trial-report-place";
import {
    hideTrialReportToday,
    isTrialReportHiddenToday,
    readTrialReportHiddenDay,
    subscribeTrialReportHidden,
} from "@/lib/billing/trial-report-hidden";

// Only a shop on trial from its fifth day, or one its trial locked, renders them.
const TrialReportCard = dynamic(() => import("./trial-report-card").then((mod) => mod.TrialReportCard), { ssr: false });
const TrialWaitingCard = dynamic(() => import("./trial-waiting-card").then((mod) => mod.TrialWaitingCard), { ssr: false });

/**
 * The trial report where it belongs (lib/billing/trial-report-place.ts), for
 * the people the database lets read it: the shop's admins and staff who may
 * see its finances. On Home it is hidden for the rest of the day once the
 * merchant closes it; beside the lock it stays.
 */
export function TrialReportSlot({
    place,
    lockReason = null,
    firstOrderHref = null,
    className,
}: {
    place: TrialReportPlace;
    /** The lock screen's reason; Home has none. */
    lockReason?: BillingLock["reason"];
    /** Where this page helps a shop with no order bring the first one. */
    firstOrderHref?: string | null;
    className?: string;
}) {
    const { tenantId } = useAuth();
    const { data: tenant } = useTenant();
    const { canReveal } = useFinancialVisibility();
    const tenantStatus = tenant && !isBillingExempt(tenant.plan) ? tenant.status : null;
    const mayShow = canReveal && trialReportMayShow(place, { tenantStatus, lockReason });
    const { data: facts } = useTrialReport(mayShow);
    const hiddenDay = useSyncExternalStore(
        subscribeTrialReportHidden,
        () => (tenantId ? readTrialReportHiddenDay(tenantId) : null),
        () => null,
    );
    const [closed, setClosed] = useState(false);
    const onHome = place === "home";
    // Google Play's copy of the app sells nothing (hooks/use-play-app.ts).
    const sells = !usePlayApp() && onHome;
    const { data: billing } = useBillingLock(mayShow && sells);

    if (!tenantId || !facts) return null;
    if (onHome && (closed || isTrialReportHiddenToday(hiddenDay))) return null;
    if (!trialReportShows(place, { tenantStatus, lockReason, facts })) return null;

    const hide = onHome
        ? () => {
            setClosed(true);
            hideTrialReportToday(tenantId);
        }
        : null;
    if (facts.orders === 0) return <TrialWaitingCard facts={facts} firstOrderHref={firstOrderHref} onHide={hide} className={className} />;

    // The renewal takes the first month from the wallet by itself, unless it is switched off.
    const covered = !!billing && !billing.renewal_off && billing.balance_iqd !== null && billing.balance_iqd >= billing.price_iqd;
    return (
        <TrialReportCard
            facts={facts}
            pay={!sells || !billing ? null : covered ? "covered" : billing.can_pay ? "go" : null}
            stops={sells && !facts.ended && tenantStatus === "trial"}
            onHide={hide}
            className={className}
        />
    );
}
