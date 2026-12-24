import type { QueryClient } from "@tanstack/react-query";

/** How long no read may be in flight before the page counts as quiet: long enough to span one read starting after another. */
export const QUIET_MS = 1000;
/** Waited at most this long: one stuck read must not hold work back for the whole visit. */
export const QUIET_MAX_MS = 20_000;

/**
 * Run `run` once the page has what it opened for: its files are loaded and no
 * query has been in flight for QUIET_MS. For work that only helps the NEXT
 * page, so it never shares a slow link with the figures this one is waiting
 * for. Returns a cancel.
 */
export function whenPageQuiet(queryClient: QueryClient, run: () => void): () => void {
    let quiet: ReturnType<typeof setTimeout> | undefined;

    const finish = () => {
        stop();
        run();
    };
    const check = () => {
        const busy = document.readyState !== "complete" || queryClient.isFetching() > 0;
        if (busy) {
            clearTimeout(quiet);
            quiet = undefined;
        } else {
            quiet ??= setTimeout(finish, QUIET_MS);
        }
    };
    const giveUp = setTimeout(finish, QUIET_MAX_MS);
    const unsubscribe = queryClient.getQueryCache().subscribe(check);
    window.addEventListener("load", check);
    const stop = () => {
        clearTimeout(quiet);
        clearTimeout(giveUp);
        unsubscribe();
        window.removeEventListener("load", check);
    };

    check();
    return stop;
}
