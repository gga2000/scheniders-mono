"use client";

// Decides when the morning card comes up: by itself once a day, over a page
// at rest, and again whenever the sun on Home is pressed.

import { useCallback, useEffect, useEffectEvent, useMemo } from "react";
import { preload } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { useGuideOnScreen, usePageWindowOpen } from "@/components/merchant-guide/use-page-window";
import { useLanguage } from "@/hooks/use-language";
import { useBaghdadDay, useSettled } from "@/hooks/use-quiet-moment";
import { toast } from "@/hooks/use-toast";
import { dayBriefDue, dayBriefView, readBriefDay } from "@/lib/day-brief/brief";
import { calmPage } from "@/lib/merchant-guide/daily";
import { PERMISSIONS, isAdminRole } from "@/lib/permissions";
import { canAccessRoute } from "@/lib/route-permissions";
import { BRIEF_SKY, DayBriefCard } from "./day-brief-card";
import { useDayBriefStore } from "./day-brief-store";
import { useDayBriefFacts, useMarkBriefSeen, useTrialStepsFirst } from "./use-day-brief";

export function DayBrief({ tenantId, userId, role }: { tenantId: string; userId: string; role: string }) {
    const { t } = useLanguage();
    const { profile, permissions } = useAuth();
    const pathname = usePathname() ?? "/";
    const router = useRouter();
    const day = useBaghdadDay();
    const { open, asked, show, close } = useDayBriefStore();
    const markSeen = useMarkBriefSeen(tenantId, userId, day);

    const mayAsk = readBriefDay(tenantId, userId) !== day && calmPage(pathname);
    const stepsFirst = useTrialStepsFirst(tenantId, userId, role, mayAsk);
    const { data: facts, refetch } = useDayBriefFacts(tenantId, userId, day, mayAsk && !stepsFirst);
    const view = useMemo(
        () =>
            facts &&
            dayBriefView(facts, {
                confirm: isAdminRole(role) || permissions.includes(PERMISSIONS.EDIT_ORDERS),
                pack: canAccessRoute("/printing", role, permissions),
                returns: canAccessRoute("/returns", role, permissions),
            }),
        [facts, role, permissions],
    );

    const comes = mayAsk && !stepsFirst && !!facts && !!view && dayBriefDue(facts, view);
    // The sky is on the device by the time the card opens.
    if (comes || asked) preload(BRIEF_SKY, { as: "image" });

    const guideUp = useGuideOnScreen();
    const windowOpen = usePageWindowOpen(null);
    // At rest again after each window: one that closes may be handing over to the next.
    const settled = useSettled(`${day} ${pathname} ${windowOpen}`);
    const due = comes && settled && !guideUp && !windowOpen;
    useEffect(() => {
        if (!due) return;
        show();
        markSeen();
    }, [due, show, markSeen]);

    // By hand: the numbers as they are now, whatever the day already showed.
    const openByHand = useEffectEvent(async () => {
        const { error } = await refetch();
        if (error) {
            close();
            toast.error(t("dayBrief.openFailed"));
            return;
        }
        show();
        markSeen();
    });
    useEffect(() => {
        if (asked) void openByHand();
    }, [asked]);

    // Leaving the shop or signing out takes the card with it.
    useEffect(() => close, [close, tenantId, userId]);

    const go = useCallback(
        (href: string) => {
            close();
            router.push(href);
        },
        [close, router],
    );

    if (!view) return null;
    return <DayBriefCard open={open} view={view} name={profile?.display_name ?? ""} owner={isAdminRole(role)} onGo={go} onClose={close} />;
}
