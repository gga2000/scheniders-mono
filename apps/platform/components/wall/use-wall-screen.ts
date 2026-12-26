"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { DASHBOARD_KEY } from "@/lib/analytics/dashboard-metrics-read";
import { baghdadDayKey } from "@/lib/order-window";

const HANDS_OFF_MS = 3_000;
const MINUTE_MS = 60_000;

/**
 * A screen left on all day: it does not go to sleep, a new day starts at zero,
 * and its buttons and the mouse arrow are there only while somebody moves the
 * mouse or presses a key.
 */
export function useWallScreen() {
    const queryClient = useQueryClient();
    const [touched, setTouched] = useState(true);
    const [full, setFull] = useState(false);

    useEffect(() => {
        let timer: number | undefined;
        const touch = () => {
            setTouched(true);
            window.clearTimeout(timer);
            timer = window.setTimeout(() => setTouched(false), HANDS_OFF_MS);
        };
        const onFull = () => setFull(document.fullscreenElement !== null);
        const events = ["pointermove", "pointerdown", "keydown"] as const;
        events.forEach((name) => window.addEventListener(name, touch));
        document.addEventListener("fullscreenchange", onFull);
        touch();
        return () => {
            window.clearTimeout(timer);
            events.forEach((name) => window.removeEventListener(name, touch));
            document.removeEventListener("fullscreenchange", onFull);
        };
    }, []);

    useEffect(() => {
        let lock: WakeLockSentinel | null = null;
        let left = false;
        // The browser lets go of it whenever the page is hidden. Refused (battery saving, an old browser): the screen follows its own setting.
        const hold = () => {
            if (document.hidden || !("wakeLock" in navigator)) return;
            navigator.wakeLock.request("screen").then(
                (held) => { if (left) void held.release(); else lock = held; },
                () => undefined,
            );
        };
        hold();
        document.addEventListener("visibilitychange", hold);
        return () => {
            left = true;
            document.removeEventListener("visibilitychange", hold);
            void lock?.release();
        };
    }, []);

    useEffect(() => {
        let day = baghdadDayKey(new Date());
        const timer = window.setInterval(() => {
            const today = baghdadDayKey(new Date());
            if (today === day) return;
            day = today;
            void queryClient.invalidateQueries({ queryKey: DASHBOARD_KEY });
        }, MINUTE_MS);
        return () => window.clearInterval(timer);
    }, [queryClient]);

    const toggleFull = () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
    return { touched, full, toggleFull };
}
