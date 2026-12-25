"use client";

import { useAuth } from "@/components/auth/auth-provider";
import { useViewport } from "@/hooks/use-viewport";
import { useSideReadsHeld } from "@/lib/first-load-hold";

/** The goal's small looks, like the celebrations, wait for the page's own first list. Phones have no room for them. */
export function useGoalsReady(): boolean {
    const { tenantId, role } = useAuth();
    const { isMobile } = useViewport();
    const held = useSideReadsHeld();
    return !!tenantId && !!role && !held && !isMobile;
}
