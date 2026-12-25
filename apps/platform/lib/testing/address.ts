import { useSyncExternalStore } from "react";

const MOVED = "test:address";

// Next follows pushState and replaceState by itself; a test's browser says nothing when they are called.
for (const step of ["pushState", "replaceState"] as const) {
    const real = window.history[step].bind(window.history);
    window.history[step] = (...args) => {
        real(...args);
        window.dispatchEvent(new Event(MOVED));
    };
}

function subscribe(onMove: () => void) {
    window.addEventListener(MOVED, onMove);
    window.addEventListener("popstate", onMove);
    return () => {
        window.removeEventListener(MOVED, onMove);
        window.removeEventListener("popstate", onMove);
    };
}

/** Next's `useSearchParams` for a test: the page's own address, through every pushState and Back. */
export const useAddressParams = () => new URLSearchParams(useSyncExternalStore(subscribe, () => window.location.search));
