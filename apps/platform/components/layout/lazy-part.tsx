"use client";

import { useCallback, useEffect, useEffectEvent, useState, type ComponentType, type ReactNode } from "react";
import { useLanguage } from "@/components/providers/language-provider";
import { toast } from "@/hooks/use-toast";
import { reportError } from "@/lib/report-error";

type Load<T> = () => Promise<T>;

/** What is here already, by its loader: asked for again, it shows at once, without its placeholder first. */
const downloaded = new WeakMap<object, unknown>();
const partOf = <T,>(load: Load<T>) => (downloaded.get(load) as T | undefined) ?? null;

/**
 * Code the app shell needs only once it is used, or null until it is here.
 * It downloads the first time `when` is true and stays after. A failed
 * download tries again by itself when the connection or the tab comes back.
 */
export function useLazyPart<T>(load: Load<T>, when: boolean, onFail: (error: unknown) => void): { part: T | null; failed: boolean; retry: () => void } {
    const [part, setPart] = useState<T | null>(() => (when ? partOf(load) : null));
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
                if (live) setPart(() => loaded);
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

interface LazyPartProps<P extends object> {
    load: Load<ComponentType<P>>;
    /** Downloads the part the first time this is true. It stays mounted after, so closing can animate. */
    when: boolean;
    props: P;
    /**
     * The part could not be downloaded. Put back what asked for it (close the
     * window), so the next tap tries again. Without this, nobody can tap again:
     * the part tries by itself when the connection or the tab comes back.
     */
    onFail?: () => void;
    /** Shown in its place until it arrives. */
    fallback?: ReactNode;
    /** For parts nobody tapped for: a failed download is reported, not shown. */
    silent?: boolean;
}

/**
 * A part of the app shell whose code downloads when it is first needed, not
 * with every page. Unlike next/dynamic, a failed download never throws: on a
 * dropped connection it would take the whole page down with it (these sit
 * under the root error boundary), and it would stay failed until a reload.
 */
export function LazyPart<P extends object>({ load, when, props, onFail, fallback = null, silent = false }: LazyPartProps<P>) {
    const { t } = useLanguage();
    const { part: Part } = useLazyPart(load, when, (error) => {
        reportError(error);
        if (!silent) toast.error(t("errorText.partTitle"), t("common.loadFailedOfflineHint"));
        onFail?.();
    });

    return Part ? <Part {...props} /> : when ? fallback : null;
}

/** Starts a part's download early (pointer over its button). Opening it retries and reports a failure. */
export function warmPart<T>(load: Load<T>): void {
    load().then((loaded) => downloaded.set(load, loaded), () => undefined);
}
