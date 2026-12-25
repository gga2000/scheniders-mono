"use client";

import { useEffect, useEffectEvent, useState, type ComponentType, type ReactNode } from "react";
import { useLanguage } from "@/components/providers/language-provider";
import { toast } from "@/hooks/use-toast";
import { reportError } from "@/lib/report-error";

type LoadPart<P> = () => Promise<ComponentType<P>>;

/** Parts already downloaded, by their loader: one mounted again shows at once, without its placeholder first. */
const downloaded = new WeakMap<object, unknown>();
const partOf = <P,>(load: LoadPart<P>) => (downloaded.get(load) as ComponentType<P> | undefined) ?? null;

interface LazyPartProps<P extends object> {
    load: LoadPart<P>;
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
    const [Part, setPart] = useState<ComponentType<P> | null>(() => (when ? partOf(load) : null));
    const [attempt, setAttempt] = useState(0);
    const failed = useEffectEvent((error: unknown) => {
        reportError(error);
        if (!silent) toast.error(t("common.error"), t("common.loadFailedOfflineHint"));
        onFail?.();
    });

    useEffect(() => {
        if (!when || Part) return;
        let live = true;
        const retry = () => setAttempt((n) => n + 1);
        load().then(
            (loaded) => {
                downloaded.set(load, loaded);
                if (live) setPart(() => loaded);
            },
            (error: unknown) => {
                if (!live) return;
                failed(error);
                window.addEventListener("online", retry);
                window.addEventListener("focus", retry);
            },
        );
        return () => {
            live = false;
            window.removeEventListener("online", retry);
            window.removeEventListener("focus", retry);
        };
    }, [when, Part, load, attempt]);

    return Part ? <Part {...props} /> : when ? fallback : null;
}

/** Starts a part's download early (pointer over its button). Opening it retries and reports a failure. */
export function warmPart<P>(load: LoadPart<P>): void {
    load().then((loaded) => downloaded.set(load, loaded), () => undefined);
}
