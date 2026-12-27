import { useIsPresent } from "framer-motion";
import { useEffect, useEffectEvent, useState } from "react";

/** The part of the browser's CloseWatcher this uses. Safari and Firefox do not have it yet. */
interface BackWatcher extends EventTarget {
    destroy: () => void;
}

/**
 * The phone's Back closes this window instead of leaving the page under it. The
 * newest window hears it first. One watcher hears one Back, so a window that
 * stays open after it (it asked "are you sure?") starts a new one.
 */
export function useBackCloses(onClose: (() => void) | undefined) {
    // While the window slides away, Back belongs to the page again.
    const isOpen = useIsPresent();
    const closes = onClose !== undefined;
    const [heard, setHeard] = useState(0);
    const onBack = useEffectEvent(() => onClose?.());

    useEffect(() => {
        const CloseWatcher = (window as Window & { CloseWatcher?: new () => BackWatcher }).CloseWatcher;
        if (!isOpen || !closes || !CloseWatcher) return;
        const watcher = new CloseWatcher();
        watcher.addEventListener("close", () => {
            onBack();
            setHeard((times) => times + 1);
        });
        return () => watcher.destroy();
    }, [isOpen, closes, heard]);
}
