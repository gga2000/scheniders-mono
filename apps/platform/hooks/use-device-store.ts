"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { z } from "zod";

const listeners = new Set<() => void>();
function subscribe(onChange: () => void) {
    listeners.add(onChange);
    window.addEventListener("storage", onChange);
    return () => {
        listeners.delete(onChange);
        window.removeEventListener("storage", onChange);
    };
}

function parse<S extends z.ZodTypeAny>(schema: S, raw: string | null): z.output<S> | null {
    if (!raw) return null;
    try {
        return schema.parse(JSON.parse(raw));
    } catch {
        // Written by an older version of the app: something unfinished, nothing that was saved.
        return null;
    }
}

/** One thing kept on this device under `key`, the same in every part that reads it. `write` is given what is there now; null takes it away. */
export function useDeviceStore<S extends z.ZodTypeAny>(key: string, schema: S) {
    const raw = useSyncExternalStore(subscribe, () => localStorage.getItem(key), () => null);
    const value = useMemo(() => parse(schema, raw), [schema, raw]);
    const write = useCallback((change: (now: z.output<S> | null) => z.input<S> | null) => {
        const next = change(parse(schema, localStorage.getItem(key)));
        if (next === null) localStorage.removeItem(key);
        else localStorage.setItem(key, JSON.stringify(next));
        listeners.forEach((tell) => tell());
    }, [key, schema]);
    return [value, write] as const;
}
