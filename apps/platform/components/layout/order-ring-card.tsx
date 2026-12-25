"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing, Loader2, Smartphone } from "lucide-react";
import { useGuideProgress } from "@/components/merchant-guide/use-merchant-guide-data";
import { QuietLink } from "@/components/layout/quiet-link";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useNotificationPush } from "@/hooks/use-notification-push";
import { useTenant } from "@/hooks/use-tenant";
import { ANDROID_INSTALL_PATH } from "@/lib/android-app";
import { linkedAppDeviceId } from "@/lib/android-app-client";
import { readRingState, ringStateKey, type RingState } from "@/lib/order-ring";
import { cn } from "@/lib/utils";

/** The two pages an owner opens to look for orders. */
const PAGES: ReadonlySet<string> = new Set(["/orders", "/dashboard"]);
/** «مو هسه» hides the card this long. An order that rang nowhere brings it back once more. */
const LATER_MS = 3 * 24 * 60 * 60 * 1000;

const laterKey = (tenantId: string, state: RingState) => `fermi:ringLater:${tenantId}:${state}`;
const putOff = (tenantId: string, state: RingState) => Number(window.localStorage.getItem(laterKey(tenantId, state)) ?? 0) > Date.now();

/**
 * Tells the owner of an open shop that a new order would ring nowhere, until
 * one computer or phone does. A browser only shows pop-ups after its own
 * "allow", so nobody can switch this on for them: on 24 Dec 2026 no shop but
 * the first had a single device on (whole-app audit, D-05).
 */
export function OrderRingCard() {
    const pathname = usePathname();
    const { user, tenantId, role, supportView } = useAuth();
    const { data: tenant } = useTenant();
    const owner = role === "admin" && supportView === null && !!tenant && !tenant.is_demo;
    const candidate = PAGES.has(pathname ?? "") && owner && !!user?.id && !!tenantId;

    // The shop is open once the basics are done; older shops never had them.
    const progress = useGuideProgress(tenantId, user?.id ?? null, candidate);
    const open = progress.isSuccess && (progress.data === null || progress.data.foundation_done_at !== null);
    const { data: state } = useQuery({
        queryKey: ringStateKey(tenantId, user?.id),
        enabled: candidate && open,
        staleTime: 60_000,
        queryFn: () => {
            if (!tenantId || !user?.id) throw new Error("order ring: the store is not known yet");
            return readRingState(tenantId, user.id);
        },
    });

    if (!candidate || !open || !state || state === "fine") return null;
    return <RingCard key={state} tenantId={tenantId} state={state} />;
}

function RingCard({ tenantId, state }: { tenantId: string; state: Exclude<RingState, "fine"> }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { user } = useAuth();
    const queryClient = useQueryClient();
    const push = useNotificationPush();
    const [hidden, setHidden] = useState(() => putOff(tenantId, state));

    // Turned on here, or in the bell: ask again, and the card goes.
    const rings = push.enabled;
    useEffect(() => {
        if (rings) void queryClient.invalidateQueries({ queryKey: ringStateKey(tenantId, user?.id) });
    }, [rings, queryClient, tenantId, user?.id]);

    // The app has its own line and switch for its phone.
    if (hidden || rings || push.availability === "loading" || push.availability === "unconfigured" || linkedAppDeviceId()) return null;

    const here = push.availability === "ready";
    const unheard = state === "unheard";
    const later = () => {
        window.localStorage.setItem(laterKey(tenantId, state), String(Date.now() + LATER_MS));
        setHidden(true);
    };
    const main = "inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#ffd29a] px-5 text-sm font-bold text-[#1d1715] transition-opacity hover:opacity-90 disabled:opacity-60";
    const quiet = "inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-white ring-1 ring-inset ring-white/35 transition-colors hover:bg-white/10";

    return (
        <div className="mx-auto max-w-[1800px] px-4 pt-4 md:px-8">
            <section
                role="status"
                data-testid="order-ring-card"
                data-state={state}
                className={cn("flex flex-wrap items-center gap-x-5 gap-y-4 rounded-3xl p-5 text-white", unheard ? "bg-[#d91f36]" : "bg-[#1d1715] dark:ring-1 dark:ring-inset dark:ring-white/10")}
            >
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#ffd29a] text-[#1d1715]">
                    <BellRing className="h-6 w-6" aria-hidden="true" />
                </span>
                <div dir={dir} className="min-w-0 flex-1 basis-64 text-left">
                    <p className="text-lg font-bold leading-snug">{t(unheard ? "notifications.ring.unheardTitle" : "notifications.ring.title")}</p>
                    <p className="mt-0.5 text-sm text-white/80">{t(here ? "notifications.ring.body" : "notifications.ring.blockedBody")}</p>
                </div>
                <div className="flex items-center gap-2 max-md:w-full max-md:flex-col-reverse max-md:items-stretch">
                    <button type="button" onClick={later} className="h-11 px-3 text-sm font-semibold text-white/80 hover:text-white">
                        {t("notifications.ring.later")}
                    </button>
                    <QuietLink href={ANDROID_INSTALL_PATH} className={here ? quiet : main}>
                        <Smartphone className="h-4 w-4" aria-hidden="true" />
                        {t("notifications.ring.phone")}
                    </QuietLink>
                    {here && (
                        <button type="button" onClick={push.toggle} disabled={push.busy} className={main}>
                            {push.busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <BellRing className="h-4 w-4" aria-hidden="true" />}
                            {t("notifications.ring.on")}
                        </button>
                    )}
                </div>
            </section>
        </div>
    );
}
