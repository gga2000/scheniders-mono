"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * A value that is still being changed (a stepper, a slider): it shows at once,
 * and is saved when it rests, or when its place on the page goes away. Saves
 * never overlap. When a save ends, what the server says shows again.
 */
export function useResting<V>(saved: V, save: (value: V) => Promise<unknown>, rest = 700): [V, (value: V) => void] {
    const [moving, setMoving] = useState<{ value: V } | null>(null);
    const waiting = useRef<{ value: V } | null>(null);
    const queue = useRef<Promise<unknown>>(Promise.resolve());
    const latestSave = useRef(save);
    useEffect(() => { latestSave.current = save; });

    const flush = useCallback(() => {
        const change = waiting.current;
        if (!change) return;
        waiting.current = null;
        queue.current = queue.current.then(() => latestSave.current(change.value)).finally(() => setMoving((now) => (now === change ? null : now)));
    }, []);

    useEffect(() => {
        if (!moving) return;
        const timer = setTimeout(flush, rest);
        return () => clearTimeout(timer);
    }, [moving, rest, flush]);
    useEffect(() => flush, [flush]);

    const change = useCallback((value: V) => {
        const next = { value };
        waiting.current = next;
        setMoving(next);
    }, []);

    return [moving ? moving.value : saved, change];
}
