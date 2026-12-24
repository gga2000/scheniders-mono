"use client";

import { useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { LazyPart } from "@/components/layout/lazy-part";
import { useSideReadsHeld } from "@/lib/first-load-hold";
import { GUIDE_DEBUG_PARAM, readGuideDebugOpen } from "@/lib/merchant-guide/debug";

const loadGuide = () => import("./merchant-guide").then((m) => m.MerchantGuide);
const loadDebugPanel = () => import("./guide-debug-panel").then((m) => m.GuideDebugPanel);

const NO_PROPS = {};
const neverChanges = () => () => undefined;

/**
 * The setup guide and its hidden checking panel (?guide-debug=1), on every
 * page. The guide decides itself what to show; its code waits for a signed-in
 * person in a shop, and for the page's own first list.
 */
export function MerchantGuideHost() {
    const { user, tenantId, role } = useAuth();
    const held = useSideReadsHeld();
    const debugAsked = useSearchParams()?.has(GUIDE_DEBUG_PARAM) ?? false;
    const debugKept = useSyncExternalStore(neverChanges, readGuideDebugOpen, () => false);

    return (
        <>
            <LazyPart load={loadGuide} when={!!user && !!tenantId && !!role && !held} props={NO_PROPS} silent />
            <LazyPart load={loadDebugPanel} when={debugAsked || debugKept} props={NO_PROPS} silent />
        </>
    );
}
