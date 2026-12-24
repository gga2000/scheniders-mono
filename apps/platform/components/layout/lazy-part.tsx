"use client";

import { useEffect, useEffectEvent, useState, type ComponentType } from "react";
import { useLanguage } from "@/components/providers/language-provider";
import { toast } from "@/hooks/use-toast";
import { reportError } from "@/lib/report-error";

type LoadPart<P> = () => Promise<ComponentType<P>>;

interface LazyPartProps<P extends object> {
    load: LoadPart<P>;
    /** Downloads the part the first time this is true. It stays mounted after, so closing can animate. */
    when: boolean;
    props: P;
    /**
     * The part could not be downloaded. Put back what asked for it (close the
     * window), so the next tap tries again.
     */
    onFail?: () => void;
    /** For parts nobody tapped for: a failed download is reported, not shown. */
    silent?: boolean;
}

/**
 * A part of the app shell whose code downloads when it is first needed, not
 * with every page. Unlike next/dynamic, a failed download never throws: on a
 * dropped connection it would take the whole page down with it (these sit
 * under the root error boundary), and it would stay failed until a reload.
 */
export function LazyPart<P extends object>({ load, when, props, onFail, silent = false }: LazyPartProps<P>) {
    const { t } = useLanguage();
    const [Part, setPart] = useState<ComponentType<P> | null>(null);
    const failed = useEffectEvent((error: unknown) => {
        reportError(error);
        if (!silent) toast.error(t("common.error"), t("common.loadFailedOfflineHint"));
        onFail?.();
    });

    useEffect(() => {
        if (!when || Part) return;
        let live = true;
        load().then(
            (loaded) => { if (live) setPart(() => loaded); },
            (error: unknown) => { if (live) failed(error); },
        );
        return () => { live = false; };
    }, [when, Part, load]);

    return Part ? <Part {...props} /> : null;
}

/** Starts a part's download early (pointer over its button). Opening it retries and reports a failure. */
export function warmPart<P>(load: LoadPart<P>): void {
    load().catch(() => undefined);
}
