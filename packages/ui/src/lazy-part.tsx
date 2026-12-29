"use client";

import { useCallback, useEffect, useEffectEvent, useState, type ComponentType, type ReactNode } from "react";

type Load<T> = () => Promise<T>;

/** What is here already, by its loader: asked for again, it shows at once, without its placeholder first. */
const downloaded = new WeakMap<object, unknown>();
const partOf = <T,>(load: Load<T>) => (downloaded.get(load) as T | undefined) ?? null;

/**
 * Code a page needs only once it is used, or null until it is here.
 * It downloads the first time `when` is true and stays after. A failed
 * download tries again by itself when the connection or the tab comes back.
 * Asked for another part (a different `load`), it lets go of the one it had.
 * So `load` must be the same function on every render.
 */
export function useLazyPart<T>(load: Load<T>, when: boolean, onFail: (error: unknown) => void): { part: T | null; failed: boolean; retry: () => void } {
    const [held, setHeld] = useState<{ load: Load<T>; part: T } | null>(() => {
        const ready = when ? partOf(load) : null;
        return ready && { load, part: ready };
    });
    const part = held?.load === load ? held.part : null;
    const [attempt, setAttempt] = useState(0);
    const [failedAttempt, setFailedAttempt] = useState<number | null>(null);
    const tellFailure = useEffectEvent(onFail);
    const retry = useCallback(() => setAttempt((n) => n + 1), []);

    useEffect(() => {
        if (!when || part) return;
        let live = true;
        load().then(
            (loaded) => {
                downloaded.set(load, loaded);
                if (live) setHeld({ load, part: loaded });
            },
            (error: unknown) => {
                if (!live) return;
                setFailedAttempt(attempt);
                tellFailure(error);
                window.addEventListener("online", retry);
                window.addEventListener("focus", retry);
            },
        );
        return () => {
            live = false;
            window.removeEventListener("online", retry);
            window.removeEventListener("focus", retry);
        };
    }, [when, part, load, attempt, retry]);

    // Downloaded ahead of time: here from the first moment it is needed, not one frame later.
    return { part: part ?? (when ? partOf(load) : null), failed: failedAttempt === attempt, retry };
}

export interface LazyPartProps<P extends object> {
    load: Load<ComponentType<P>>;
    /** Downloads the part the first time this is true. It stays mounted after, so closing can animate. */
    when: boolean;
    props: P;
    /** Shown in its place until it arrives. */
    fallback?: ReactNode;
}

/**
 * A part whose code downloads when it is first needed, not with every page.
 * Unlike next/dynamic, a failed download never throws: on a dropped
 * connection it would take the whole page down with it, and it would stay
 * failed until a reload. Each app wraps this once, to say a failure in its own
 * words (components/layout/lazy-part.tsx, components/shared/lazy-part.tsx).
 */
export function LazyPart<P extends object>({ load, when, props, onFail, fallback = null }: LazyPartProps<P> & { onFail: (error: unknown) => void }) {
    const { part: Part } = useLazyPart(load, when, onFail);
    return Part ? <Part {...props} /> : when ? fallback : null;
}

/** Starts a part's download early (pointer over its button). Opening it retries and reports a failure. */
export function warmPart<T>(load: Load<T>): void {
    load().then((loaded) => downloaded.set(load, loaded), () => undefined);
}
