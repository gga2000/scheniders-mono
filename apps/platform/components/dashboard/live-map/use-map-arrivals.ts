"use client";

import { useEffect, useRef, useState } from "react";
import { arrivalsSince, readMapSeen, rememberMapSeen, seenAfter, type Arrival, type MapOrder } from "@/lib/analytics/map-arrivals";

/**
 * Where an arrival is: not here yet, its governorate lit with its name over it,
 * on its way to the pile, or on the pile while the light goes out.
 */
export type ArrivalStage = "waiting" | "lit" | "flying" | "landed";
export interface StagedArrival extends Arrival {
    stage: ArrivalStage;
    /** Its orders stood in the number before they were known to be new. */
    counted: boolean;
}

/** The first light waits until the eye has found the card. */
const FIRST_MS = 420;
/** Then one governorate after the other. Many come closer together, so all are in within a few seconds. */
const STEP_MS = 760;
const ALL_WITHIN_MS = 3200;

interface Book<T> {
    period: string;
    /** The period's orders and the newest ones, as they stood when neither was being read. */
    facts: T;
    newest: readonly MapOrder[] | undefined;
    seen: number | null;
    arrivals: StagedArrival[];
    /** The time between two lights. */
    step: number;
}

/**
 * Walks the orders that came in since this device last looked at the map onto
 * the card, one governorate after the other. They count for nothing until they
 * land, so the number climbs with them; but a number somebody was already
 * reading is not taken back for it. Nobody looking: they wait. Less motion
 * asked for: they are simply there.
 */
export function useMapArrivals<T>({ tenantId, period, from, facts, newest, settled, looking }: {
    tenantId: string;
    /** What the card counts, and the first moment of it (null: everything ever). */
    period: string;
    from: number | null;
    facts: T;
    newest: readonly MapOrder[] | undefined;
    /** Neither of the two is being read right now, so they tell the same story. */
    settled: boolean;
    looking: boolean;
}) {
    const [book, setBook] = useState<Book<T>>({ period, facts, newest: undefined, seen: null, arrivals: [], step: STEP_MS });
    if (book.period !== period || (settled && (book.facts !== facts || book.newest !== newest))) {
        const seen = book.newest ? book.seen : readMapSeen(tenantId);
        const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? true;
        // One from before the period lights nothing: the card does not count it.
        const fresh = settled && newest && seen !== null && !still ? arrivalsSince(newest, Math.max(seen, (from ?? 0) - 1)) : [];
        const counted = looking && !book.newest;
        const arrivals = [...(book.period === period ? book.arrivals : []), ...fresh.map((arrival) => ({ ...arrival, stage: "waiting" as const, counted }))];
        setBook({
            period,
            facts,
            newest: settled ? newest : book.newest,
            seen: settled && newest ? seenAfter(newest) : book.seen,
            arrivals,
            step: fresh.length > 0 ? Math.min(STEP_MS, ALL_WITHIN_MS / arrivals.length) : book.step,
        });
    }

    // Once they are looked at, they are not new here any more, also when the page is left halfway.
    useEffect(() => {
        if (looking && book.seen !== null) rememberMapSeen(tenantId, book.seen);
    }, [looking, book.seen, tenantId]);

    const moveTo = (key: string, stage: ArrivalStage) =>
        setBook((now) => ({ ...now, arrivals: now.arrivals.map((arrival) => (arrival.key === key ? { ...arrival, stage } : arrival)) }));
    const forget = (key: string) => setBook((now) => ({ ...now, arrivals: now.arrivals.filter((arrival) => arrival.key !== key) }));

    const next = book.arrivals.find((arrival) => arrival.stage === "waiting")?.key;
    const lastLit = useRef(Number.NEGATIVE_INFINITY);
    useEffect(() => {
        if (!looking || !next) return;
        const stepLeft = lastLit.current + book.step - performance.now();
        const timer = window.setTimeout(() => {
            lastLit.current = performance.now();
            moveTo(next, "lit");
        }, stepLeft > 0 ? stepLeft : FIRST_MS);
        return () => window.clearTimeout(timer);
    }, [looking, next, book.step]);

    return { ...book, moveTo, forget };
}
