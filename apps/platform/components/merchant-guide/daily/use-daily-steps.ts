"use client";

// Reads the daily steps of the trial, writes each one down the first time
// the shop shows it, and says what to show now: the day's card, the moment
// after a finished step, or neither (lib/merchant-guide/daily.ts).

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { hasPassed } from "@/components/settings/billing/billing-format";
import { useTenant } from "@/hooks/use-tenant";
import { isBillingExempt } from "@/lib/billing-exempt";
import {
    DAILY_EVENTS,
    DAILY_STEPS,
    PRODUCTS_GOAL,
    calmPage,
    dailyView,
    readAskedDay,
    writeAskedDay,
    type DailyFacts,
    type DailyStep,
    type DailyView,
} from "@/lib/merchant-guide/daily";
import { baghdadDayKey } from "@/lib/order-window";
import { useGuideEventLog, useGuideEvents } from "../use-guide-event-log";
import { usePageWindowOpen } from "../use-page-window";
import { useDailyVisit } from "./daily-store";
import { dailyShopKey, useDailyShop, type DailyShop } from "./use-daily-facts";

/** The page is on screen this long before the day's card comes over it. */
const SETTLE_MS = 1200;
const DAY_CHECK_MS = 60_000;

function onDayMayChange(change: () => void): () => void {
    const id = window.setInterval(change, DAY_CHECK_MS);
    document.addEventListener("visibilitychange", change);
    return () => {
        window.clearInterval(id);
        document.removeEventListener("visibilitychange", change);
    };
}

const todayInBaghdad = (): string => baghdadDayKey();
const dayOf = (iso: string): string => baghdadDayKey(Date.parse(iso));

/** Today in Baghdad. A tab left open overnight wakes up on the new day. */
function useBaghdadDay(): string {
    return useSyncExternalStore(onDayMayChange, todayInBaghdad, todayInBaghdad);
}

/** True once `moment` (a page, on a day) has been still for a while with nobody typing on it. */
function useSettled(moment: string): boolean {
    const [settled, setSettled] = useState<string | null>(null);
    useEffect(() => {
        const id = window.setInterval(() => {
            const at = document.activeElement;
            if (at instanceof HTMLElement && at.matches("input, textarea, select, [contenteditable='true']")) return;
            window.clearInterval(id);
            setSettled(moment);
        }, SETTLE_MS);
        return () => window.clearInterval(id);
    }, [moment]);
    return settled === moment;
}

export interface DailyCardShown {
    kind: "ask" | "finished";
    step: DailyStep;
}

export interface DailySteps {
    /** Null outside a running trial, and until the shop has been read. */
    view: DailyView | null;
    shop: DailyShop | undefined;
    /** The card to show over the page now, if any. */
    card: DailyCardShown | null;
    /**
     * The day's card is about to come up, or was just closed on this page:
     * the page's own offers wait, so nothing asks twice in a row.
     */
    waiting: boolean;
    /** The link was copied on the card: the one step taken from a click. */
    markShared: () => void;
    /** Reads the shop again now, after something the card itself switched on. */
    recheck: () => void;
    /** Opens the next step's card by hand. */
    open: () => void;
    /** Closes whichever card is up; the day's card then stays closed until tomorrow. */
    close: () => void;
}

export function useDailySteps({
    enabled,
    tenantId,
    userId,
    openedAt,
    done,
    loading,
    busy,
}: {
    /** Off while the guide itself is hidden. */
    enabled: boolean;
    tenantId: string;
    userId: string;
    /** When the basics were finished: the first step, and its day. */
    openedAt: string | null;
    /** What the guide already knows: its own tours, and whether an order came in. */
    done: { order: boolean; delivery: boolean; look: boolean };
    /** `done` is not settled yet. */
    loading: boolean;
    /** A phase of the guide is being walked: nothing comes over it. */
    busy: boolean;
}): DailySteps {
    const pathname = usePathname() ?? "/";
    const today = useBaghdadDay();
    const queryClient = useQueryClient();
    const { data: tenant } = useTenant();
    const inTrial =
        enabled &&
        tenant?.status === "trial" && !isBillingExempt(tenant.plan) && !tenant.is_demo && !!tenant.trial_ends_at && !hasPassed(tenant.trial_ends_at);

    const { tenantId: visitOf, askedDay, opened, finished, start, look, setAskedDay, setOpened, clearFinished } = useDailyVisit();
    useEffect(() => start(tenantId, readAskedDay(tenantId)), [start, tenantId]);

    const [shared, setShared] = useState(false);
    const [closedOn, setClosedOn] = useState<string | null>(null);
    const eventsQ = useGuideEvents(tenantId, userId, inTrial);
    const events = eventsQ.data;
    // The basics know their own day better than the record, which older shops got later.
    const recorded = useMemo(
        () => (events && openedAt ? [...events.filter((row) => row.event !== DAILY_EVENTS.open), { event: DAILY_EVENTS.open, created_at: openedAt }] : events),
        [events, openedAt],
    );

    // Only what is not on record yet is read from the shop.
    const unread = useMemo(() => {
        if (!inTrial || !recorded) return null;
        const have = new Set(recorded.map((row) => row.event));
        return new Set(DAILY_STEPS.filter((id) => !have.has(DAILY_EVENTS[id])));
    }, [inTrial, recorded]);
    const { shop, loading: shopLoading } = useDailyShop(tenantId, userId, unread);

    const products = (shop?.products ?? 0) >= PRODUCTS_GOAL;
    const delivery = done.delivery || !!shop?.pricesSet;
    const ring = !!shop?.rings;
    const facts: DailyFacts = useMemo(
        () => ({ open: true, order: done.order, products, delivery, share: shared, ring, look: done.look }),
        [done.order, done.look, products, delivery, shared, ring],
    );
    const ready = inTrial && !loading && !!recorded && !shopLoading;
    const reached = useMemo(() => (ready ? DAILY_STEPS.filter((id) => id !== "open" && facts[id]).map((id) => DAILY_EVENTS[id]) : []), [ready, facts]);
    useGuideEventLog(tenantId, userId, inTrial, reached);

    const view = useMemo(() => (ready && recorded ? dailyView({ facts, recorded, today, dayOf }) : null), [ready, recorded, facts, today]);

    // A step seen open and now done gets its moment.
    const visiting = visitOf === tenantId;
    useEffect(() => {
        if (visiting && view) look(view.steps);
    }, [visiting, view, look]);

    const aside = usePageWindowOpen(null);
    const settled = useSettled(`${today} ${pathname}`);
    const mayAsk = inTrial && visiting && !busy && calmPage(pathname) && askedDay !== today;
    const due = mayAsk && !!view?.next && !view.doneToday;
    const card = useMemo((): DailyCardShown | null => {
        if (!view || !visiting || busy || aside) return null;
        if (finished) return { kind: "finished", step: finished };
        if (view.next && (opened || (due && settled))) return { kind: "ask", step: view.next };
        return null;
    }, [view, visiting, busy, aside, finished, opened, due, settled]);

    const close = useCallback((): void => {
        clearFinished();
        setOpened(false);
        setAskedDay(today);
        setClosedOn(pathname);
        writeAskedDay(tenantId, today);
    }, [clearFinished, setOpened, setAskedDay, today, pathname, tenantId]);
    const open = useCallback((): void => {
        clearFinished();
        setOpened(true);
    }, [clearFinished, setOpened]);
    const markShared = useCallback((): void => setShared(true), []);
    const recheck = useCallback((): void => void queryClient.invalidateQueries({ queryKey: dailyShopKey(tenantId) }), [queryClient, tenantId]);

    return {
        view,
        shop,
        card,
        waiting: due || closedOn === pathname || (mayAsk && (eventsQ.isPending || shopLoading || loading)),
        markShared,
        recheck,
        open,
        close,
    };
}
