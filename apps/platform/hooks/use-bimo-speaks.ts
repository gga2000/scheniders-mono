"use client";

import { usePersistedToggle } from "@/hooks/use-persisted-toggle";

/** Whether Bimo may be heard: until someone here tells him to be quiet, which each device remembers. */
export function useBimoSpeaks(): { speaks: boolean; toggle: () => void } {
    const [isQuiet, toggle] = usePersistedToggle("bimoIsQuiet");
    return { speaks: !isQuiet, toggle };
}
