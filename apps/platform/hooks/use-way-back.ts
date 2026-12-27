"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

/**
 * What the phone's back arrow does: back through the pages opened in this
 * visit, or to `above` when the app was opened right on this page (an alert, a
 * bookmark), so the arrow never leaves the app and never does nothing.
 * Mount it once, in a part that stays while pages change.
 */
export function useWayBack(pathname: string, above: string): () => void {
    const router = useRouter();
    const trail = useRef<string[]>([]);

    useEffect(() => {
        const seen = trail.current;
        if (seen.at(-1) === pathname) return;
        // The page before this one again: that was a step back.
        if (seen.at(-2) === pathname) seen.pop();
        else seen.push(pathname);
    }, [pathname]);

    return useCallback(() => {
        if (trail.current.length > 1) router.back();
        else router.push(above);
    }, [above, router]);
}
