"use client";

import { LazyPart as Part, type LazyPartProps as PartProps } from "@scheniders/ui/lazy-part";
import { useLanguage } from "@/components/providers/language-provider";
import { toast } from "@/hooks/use-toast";
import { reportError } from "@/lib/report-error";

export { useLazyPart, warmPart } from "@scheniders/ui/lazy-part";

interface LazyPartProps<P extends object> extends PartProps<P> {
    /**
     * The part could not be downloaded. Put back what asked for it (close the
     * window), so the next tap tries again. Without this, nobody can tap again:
     * the part tries by itself when the connection or the tab comes back.
     */
    onFail?: () => void;
    /** For parts nobody tapped for: a failed download is reported, not shown. */
    silent?: boolean;
}

/** A part of the merchant app that downloads when it is first needed; a failed download is said and reported. */
export function LazyPart<P extends object>({ onFail, silent = false, ...part }: LazyPartProps<P>) {
    const { t } = useLanguage();
    return (
        <Part
            {...part}
            onFail={(error) => {
                reportError(error);
                if (!silent) toast.error(t("errorText.partTitle"), t("common.loadFailedOfflineHint"));
                onFail?.();
            }}
        />
    );
}
