"use client";

import { RefreshCw } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode, type TouchEvent } from "react";
import { cn } from "@/lib/utils";

/** The spinner's way down, and how far down a let-go refreshes. */
const TRAVEL_PX = 84;
const REFRESH_AT_PX = 56;
/** The spinner moves slower than the finger, as a pulled weight does. */
const DRAG = 0.45;

interface PhonePullRefreshProps {
    onRefresh: () => Promise<void>;
    children: ReactNode;
    className?: string;
}

/** Pulled down from the top of the page, reads the list again. The browser's own pull would load the whole app again, so it is off here. */
export function PhonePullRefresh({ onRefresh, children, className }: PhonePullRefreshProps) {
    const spinner = useRef<HTMLDivElement>(null);
    const start = useRef<{ x: number; y: number } | null>(null);
    const pulled = useRef(0);
    const [refreshing, setRefreshing] = useState(false);

    useEffect(() => {
        const root = document.documentElement;
        root.style.overscrollBehaviorY = "contain";
        return () => {
            root.style.overscrollBehaviorY = "";
        };
    }, []);

    // Drawn straight on the element: a render for every move of the finger is what a cheap phone can't keep up with.
    const draw = (px: number, eased: boolean) => {
        pulled.current = px;
        if (!spinner.current) return;
        spinner.current.style.transition = eased ? "transform .22s ease, opacity .22s ease" : "none";
        spinner.current.style.transform = `translate(-50%, ${px - 24}px) rotate(${px * 3}deg)`;
        spinner.current.style.opacity = String(Math.min(1, px / REFRESH_AT_PX));
    };

    const onTouchStart = (event: TouchEvent) => {
        const { clientX: x, clientY: y } = event.touches[0];
        start.current = window.scrollY <= 0 && !refreshing && event.touches.length === 1 ? { x, y } : null;
    };
    const onTouchMove = (event: TouchEvent) => {
        if (!start.current) return;
        const down = event.touches[0].clientY - start.current.y;
        const across = Math.abs(event.touches[0].clientX - start.current.x);
        // A swipe sideways, or a page that scrolls after all, is not a pull.
        if (window.scrollY > 0 || (pulled.current === 0 && across > Math.abs(down))) {
            start.current = null;
            draw(0, true);
            return;
        }
        draw(Math.min(TRAVEL_PX, Math.max(0, down * DRAG)), false);
    };
    const onTouchEnd = async () => {
        if (!start.current) return;
        start.current = null;
        if (pulled.current < REFRESH_AT_PX) {
            draw(0, true);
            return;
        }
        draw(REFRESH_AT_PX, true);
        setRefreshing(true);
        try {
            await onRefresh();
        } finally {
            setRefreshing(false);
            draw(0, true);
        }
    };

    return (
        <div className={cn("relative", className)} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} onTouchCancel={onTouchEnd}>
            <div
                ref={spinner}
                aria-hidden="true"
                data-testid="phone-pull-spinner"
                className="pointer-events-none absolute left-1/2 top-0 z-10 grid h-11 w-11 place-items-center rounded-full bg-foreground text-background opacity-0 shadow-lg"
                style={{ transform: "translate(-50%, -24px)" }}
            >
                <RefreshCw className={cn("h-5 w-5", refreshing && "animate-spin")} />
            </div>
            {children}
        </div>
    );
}
