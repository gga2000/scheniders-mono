"use client";

// =====================================================================
// GuideDebugPanel — a hidden checking panel for the onboarding
// =====================================================================
// Ali, 16 Dec: "give me debug tools ... I will open a new store and check
// each step of the way one by one". Open any page with ?guide-debug=1 (it
// stays open on this device until its close button or ?guide-debug=0).
//
// It shows where the guide stands and why (the same reads the guide makes),
// each step's time from the guide's own record (merchant_guide_events), the
// page errors since it opened, and buttons to play the film again, restart
// the guide (the guide's own ?guide=start), refresh, and copy a report to
// paste into the chat. It reads only this person's own rows in this shop
// (RLS) and writes nothing of its own. Merchants never see it.
// =====================================================================

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/components/auth/auth-provider";
import { useTenant } from "@/hooks/use-tenant";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import {
    GUIDE_DEBUG_PARAM,
    GUIDE_DEBUG_STORAGE_KEY,
    formatTook,
    guideStage,
    guideStageLabel,
    stepTimes,
} from "@/lib/merchant-guide/debug";
import { guideHiddenOn } from "@/lib/merchant-guide/steps";
import { GuideIntro } from "./guide-intro";
import { useGuideProgress, useGuideShop } from "./use-merchant-guide-data";

const EVENT_LABEL: Record<string, string> = {
    story_seen: "Film started",
    story_done: "Film finished",
    welcome_done: "Welcome answered",
    shop_done: "Name + logo",
    product_done: "First product",
    open_done: "Shop opened",
    basics_done: "Basics finished",
    done_card_closed: "Finished card closed",
    day_order_done: "Day step: first order tried",
    day_products_done: "Day step: 3 products",
    day_delivery_done: "Day step: delivery prices",
    day_share_done: "Day step: link copied",
    day_ring_done: "Day step: orders ring",
    day_look_done: "Day step: shop look",
};

const eventRows = z.array(z.object({ event: z.string(), created_at: z.string() }));

interface PageError {
    at: string;
    text: string;
}

const OPEN_EVENT = "fermi-guide-debug";

function readOpen(): boolean {
    try {
        return window.localStorage.getItem(GUIDE_DEBUG_STORAGE_KEY) === "1";
    } catch {
        // Storage blocked (private mode, policy): the panel opens from the address only.
        return false;
    }
}

function writeOpen(open: boolean): void {
    try {
        if (open) window.localStorage.setItem(GUIDE_DEBUG_STORAGE_KEY, "1");
        else window.localStorage.removeItem(GUIDE_DEBUG_STORAGE_KEY);
    } catch {
        // Storage blocked: the panel lives for this page only.
    }
    window.dispatchEvent(new Event(OPEN_EVENT));
}

function subscribeOpen(onChange: () => void): () => void {
    window.addEventListener(OPEN_EVENT, onChange);
    window.addEventListener("storage", onChange);
    return () => {
        window.removeEventListener(OPEN_EVENT, onChange);
        window.removeEventListener("storage", onChange);
    };
}

const baghdadClock = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Baghdad",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
});
const clock = (iso: string): string => baghdadClock.format(new Date(iso));

/** Errors on this page while the panel is open: thrown, unhandled, and what the app logs as errors. */
function usePageErrors(on: boolean): PageError[] {
    const [errors, setErrors] = useState<PageError[]>([]);
    useEffect(() => {
        if (!on) return;
        const add = (text: string) => setErrors((list) => [{ at: new Date().toISOString(), text: text.slice(0, 300) }, ...list].slice(0, 30));
        const onError = (e: ErrorEvent) => add(e.message || String(e.error));
        const onRejection = (e: PromiseRejectionEvent) => add(`Unhandled: ${e.reason instanceof Error ? e.reason.message : String(e.reason)}`);
        // The app logs failed requests with console.error (lib/supabase); the
        // panel listens to them too while it is open, then puts it back.
        const original = console.error;
        console.error = (...args: unknown[]) => {
            add(args.map((a) => (a instanceof Error ? a.message : typeof a === "string" ? a : JSON.stringify(a))).join(" "));
            original(...args);
        };
        window.addEventListener("error", onError);
        window.addEventListener("unhandledrejection", onRejection);
        return () => {
            console.error = original;
            window.removeEventListener("error", onError);
            window.removeEventListener("unhandledrejection", onRejection);
        };
    }, [on]);
    return errors;
}

export function GuideDebugPanel() {
    const pathname = usePathname() ?? "/";
    const router = useRouter();
    const searchParams = useSearchParams();
    const asked = searchParams?.get(GUIDE_DEBUG_PARAM) ?? null;

    // ?guide-debug=1 opens it on this device, ?guide-debug=0 closes it.
    useEffect(() => {
        if (asked === "1") writeOpen(true);
        if (asked === "0") writeOpen(false);
    }, [asked]);
    const stored = useSyncExternalStore(subscribeOpen, readOpen, () => false);
    const on = asked === "1" || (stored && asked !== "0");

    if (!on) return null;
    return <Panel pathname={pathname} onRestart={() => router.push(`${pathname}?guide=start`)} />;
}

function Panel({ pathname, onRestart }: { pathname: string; onRestart: () => void }) {
    const { user, tenantId, role } = useAuth();
    const userId = user?.id ?? null;
    const isAdmin = role === "admin";
    const tenant = useTenant().data ?? null;
    const progressQ = useGuideProgress(tenantId, userId, true);
    const shopQ = useGuideShop(tenantId, !!tenantId, true);
    const eventsQ = useQuery({
        queryKey: ["merchant-guide-debug-events", tenantId, userId],
        enabled: !!tenantId && !!userId,
        refetchInterval: 5000,
        queryFn: async () => {
            const { data, error } = await supabase
                .from("merchant_guide_events")
                .select("event, created_at")
                .eq("tenant_id", tenantId ?? "")
                .eq("user_id", userId ?? "")
                .order("created_at", { ascending: true });
            if (error) throw error;
            return eventRows.parse(data ?? []);
        },
    });
    const errors = usePageErrors(true);
    const [small, setSmall] = useState(false);
    const [film, setFilm] = useState(false);
    const [armed, setArmed] = useState(false);
    const [copied, setCopied] = useState(false);

    const progress = progressQ.data ?? null;
    const status = shopQ.data?.status ?? null;
    const stage = guideStage({
        signedIn: !!tenantId && !!userId,
        isAdmin,
        hiddenHere: guideHiddenOn(pathname),
        progressLoaded: progressQ.isSuccess,
        progress: progress
            ? {
                  welcomed: !!progress.answers.channel,
                  logoLater: !!progress.phases.logo_later_at,
                  foundationDoneAt: progress.foundation_done_at,
                  doneSeenAt: progress.done_seen_at,
              }
            : null,
        status,
    });
    const steps = stepTimes(eventsQ.data ?? []);

    const report = useCallback(
        () =>
            JSON.stringify(
                {
                    at: new Date().toISOString(),
                    page: `${window.location.pathname}${window.location.search}`,
                    screen: `${window.innerWidth}x${window.innerHeight}`,
                    browser: navigator.userAgent,
                    shop: tenant?.display_id ?? null,
                    role,
                    stage: guideStageLabel(stage),
                    checks: status,
                    progress,
                    steps,
                    errors,
                },
                null,
                2,
            ),
        [tenant?.display_id, role, stage, status, progress, steps, errors],
    );

    const copy = (): void => {
        void navigator.clipboard.writeText(report()).then(() => {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1800);
        });
    };

    const refresh = (): void => {
        void progressQ.refetch();
        void shopQ.refetch();
        void eventsQ.refetch();
    };

    if (film) {
        return (
            <>
                <GuideIntro onContinue={() => setFilm(false)} />
                <button
                    type="button"
                    onClick={() => setFilm(false)}
                    className="fixed bottom-4 left-4 z-[80] rounded-full bg-white/90 px-4 py-2 text-xs font-bold text-neutral-900 shadow-lg"
                >
                    Close film
                </button>
            </>
        );
    }

    if (small) {
        return (
            <button
                type="button"
                data-testid="guide-debug-chip"
                onClick={() => setSmall(false)}
                className="fixed bottom-4 right-4 z-[80] flex items-center gap-2 rounded-full bg-neutral-900 px-4 py-2 font-mono text-xs text-white shadow-xl"
            >
                <span className={cn("h-2 w-2 rounded-full", errors.length ? "bg-rose-500" : "bg-emerald-400")} />
                Guide check · {guideStageLabel(stage).split(":")[0]}
            </button>
        );
    }

    const checks: [string, string, boolean | null][] = [
        ["Welcome answered", progress?.answers.channel ?? "no", !!progress?.answers.channel],
        ["Orders a day (film)", progress?.answers.orders ?? "not picked", progress?.answers.orders ? true : null],
        ["Name + logo", status ? (status.shop ? "yes" : "no") : "…", status?.shop ?? null],
        ["Ready product", shopQ.data?.firstProduct?.name ?? (status ? "none yet" : "…"), status?.product ?? null],
        ["Shop opened", status ? (status.open ? "published" : "not yet") : "…", status?.open ?? null],
        ["Logo later", progress?.phases.logo_later_at ? clock(progress.phases.logo_later_at) : "no", null],
        ["Basics finished", progress?.foundation_done_at ? clock(progress.foundation_done_at) : "no", !!progress?.foundation_done_at],
        ["Finished card closed", progress?.done_seen_at ? clock(progress.done_seen_at) : "no", !!progress?.done_seen_at],
        ["Practice orders", progress?.phases.first_order?.done_at ? "done" : progress?.phases.first_order?.started_at ? "started" : "no", progress?.phases.first_order?.done_at ? true : null],
    ];

    return (
        <aside
            data-testid="guide-debug-panel"
            className="fixed bottom-4 right-4 z-[80] flex max-h-[78vh] w-[360px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-neutral-950/95 font-mono text-[11.5px] leading-snug text-neutral-200 shadow-2xl backdrop-blur"
        >
            <header className="flex items-center gap-2 border-b border-white/10 px-3 py-2">
                <span className={cn("h-2 w-2 rounded-full", errors.length ? "bg-rose-500" : "bg-emerald-400")} />
                <span className="font-bold text-white">Guide check</span>
                <span className="text-neutral-400">
                    #{tenant?.display_id ?? "…"} · {role ?? "no role"}
                </span>
                <button type="button" onClick={() => setSmall(true)} className="ml-auto rounded px-1.5 text-neutral-400 hover:bg-white/10 hover:text-white" aria-label="Make small">
                    _
                </button>
                <button type="button" onClick={() => writeOpen(false)} className="rounded px-1.5 text-neutral-400 hover:bg-white/10 hover:text-white" aria-label="Close">
                    ×
                </button>
            </header>

            <div className="flex-1 space-y-3 overflow-y-auto px-3 py-3">
                <section>
                    <p className="text-[10px] uppercase tracking-wider text-neutral-500">Now</p>
                    <p data-testid="guide-debug-stage" className="mt-0.5 text-[13px] font-bold text-amber-300">
                        {guideStageLabel(stage)}
                    </p>
                    <p className="text-neutral-500">page {pathname}</p>
                </section>

                <section>
                    <p className="mb-1 text-[10px] uppercase tracking-wider text-neutral-500">Checks (live)</p>
                    {checks.map(([label, value, ok]) => (
                        <div key={label} className="flex justify-between gap-3">
                            <span className={ok === false ? "text-neutral-400" : "text-neutral-200"}>
                                {ok === true ? "✓ " : ok === false ? "○ " : "· "}
                                {label}
                            </span>
                            <span dir="auto" className="truncate text-right text-neutral-400">{value}</span>
                        </div>
                    ))}
                </section>

                <section>
                    <p className="mb-1 text-[10px] uppercase tracking-wider text-neutral-500">Step record (Baghdad time)</p>
                    {steps.map((s) => (
                        <div key={s.event} data-testid={`guide-debug-step-${s.event}`} className="flex justify-between gap-3">
                            <span className={s.at ? "text-emerald-300" : "text-neutral-500"}>
                                {s.at ? "✓ " : "○ "}
                                {EVENT_LABEL[s.event] ?? s.event}
                            </span>
                            <span className="text-neutral-400">
                                {s.at ? clock(s.at) : "—"}
                                {s.tookMs !== null && <span className="text-neutral-500"> +{formatTook(s.tookMs)}</span>}
                            </span>
                        </div>
                    ))}
                </section>

                <section>
                    <p className="mb-1 text-[10px] uppercase tracking-wider text-neutral-500">Errors on this page ({errors.length})</p>
                    {errors.length === 0 ? (
                        <p className="text-neutral-500">None since the panel opened</p>
                    ) : (
                        errors.map((e) => (
                            <p key={`${e.at}-${e.text}`} className="break-words text-rose-300">
                                {clock(e.at)} {e.text}
                            </p>
                        ))
                    )}
                </section>
            </div>

            <footer className="grid grid-cols-2 gap-1.5 border-t border-white/10 p-2">
                <button type="button" onClick={() => setFilm(true)} className="rounded-lg bg-white/10 px-2 py-2 font-bold text-white hover:bg-white/15">
                    Play film
                </button>
                <button type="button" onClick={refresh} className="rounded-lg bg-white/10 px-2 py-2 font-bold text-white hover:bg-white/15">
                    Refresh
                </button>
                <button
                    type="button"
                    data-testid="guide-debug-restart"
                    onClick={() => {
                        if (!armed) {
                            setArmed(true);
                            window.setTimeout(() => setArmed(false), 4000);
                            return;
                        }
                        setArmed(false);
                        onRestart();
                    }}
                    className={cn("rounded-lg px-2 py-2 font-bold", armed ? "bg-rose-600 text-white" : "bg-white/10 text-white hover:bg-white/15")}
                >
                    {armed ? "Tap again: restart" : "Restart guide"}
                </button>
                <button type="button" onClick={copy} className="rounded-lg bg-amber-400 px-2 py-2 font-bold text-neutral-950 hover:bg-amber-300">
                    {copied ? "Copied" : "Copy report"}
                </button>
            </footer>
        </aside>
    );
}
