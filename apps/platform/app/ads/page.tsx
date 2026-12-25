"use client";

import { Suspense, useState } from "react";
import { PageSkeleton } from "@scheniders/ui/skeletons";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useAuth } from "@/components/auth/auth-provider";
import { isAdminRole } from "@/lib/permissions";
import { useMetaAdsConnection } from "@/hooks/use-meta-ads";
import { AdsDashboard, type SetupEntry } from "@/components/ads/page/ads-dashboard";
import { AdsSetup } from "@/components/ads/setup/ads-setup";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { PlanLockedCard } from "@/components/plans/plan-locked-card";

/**
 * «إعلانات ميتا» (Ali's picks 2A + 3A, 2026-11-29). A shop with no Meta link
 * gets the guided setup; a linked shop gets the profit-first page, and can
 * reopen the setup's steps to change the account or the token.
 */
export default function AdsPage() {
    return (
        <Suspense fallback={<div className="min-h-screen bg-[var(--background)]"><PageSkeleton /></div>}>
            <AdsContent />
        </Suspense>
    );
}

function AdsContent() {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { role } = useAuth();
    const connection = useMetaAdsConnection();
    // Meta ad spend is a Team tool. A shop on Start that never linked Meta
    // sees what it does; one that linked it before keeps its numbers (the
    // daily sync stops until it moves up).
    const ads = usePlanFeature("ads.meta");
    // Set once the merchant is inside the setup, so it stays open after the link saves, until «شوف أرقامك».
    const [setup, setSetup] = useState<{ entry: SetupEntry } | null>(null);

    const body = connection.isPending ? (
        <PageSkeleton />
    ) : connection.isError ? (
        <p className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-left text-[13.5px] text-rose-700 dark:text-rose-300" dir={dir}>
            {t("adsPage.loadFailed")}
        </p>
    ) : !ads.allowed && connection.data === null ? (
        <PlanLockedCard feature="ads.meta" />
    ) : setup || connection.data === null ? (
        <AdsSetup
            key={setup?.entry ?? "welcome"}
            entry={setup?.entry ?? "welcome"}
            existing={connection.data}
            canManage={isAdminRole(role)}
            onStarted={() => setSetup((open) => open ?? { entry: "connect" })}
            onDone={() => setSetup(null)}
            onClose={connection.data ? () => setSetup(null) : null}
        />
    ) : (
        <AdsDashboard connection={connection.data} onOpenSetup={(entry) => setSetup({ entry })} />
    );

    return (
        <div className="bidi-text min-h-screen bg-[var(--background)] pb-16">
            <div className="mx-auto max-w-[1480px] space-y-5 px-4 pt-6 md:px-6 lg:px-8">{body}</div>
        </div>
    );
}
