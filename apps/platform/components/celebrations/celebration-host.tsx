"use client";

import { useAuth } from "@/components/auth/auth-provider";
import { LazyPart } from "@/components/layout/lazy-part";
import { useViewport } from "@/hooks/use-viewport";
import { useSideReadsHeld } from "@/lib/first-load-hold";

const loadCelebrations = () => import("./celebrations").then((m) => m.Celebrations);
const NO_PROPS = {};

/** The shop's wins on every page of the computer app. Its code and its one read wait for the page's own first list. */
export function CelebrationHost() {
    const { user, tenantId, role } = useAuth();
    const { isMobile } = useViewport();
    const held = useSideReadsHeld();
    return <LazyPart load={loadCelebrations} when={!!user && !!tenantId && !!role && !held && !isMobile} props={NO_PROPS} silent />;
}
