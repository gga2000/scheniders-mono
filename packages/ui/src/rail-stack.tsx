"use client";

/*
 * The folded sidebar's page stacks (admin app and merchant app).
 *
 * Folded to icons, a place with several pages used to hide them: the pages
 * showed only with the words open. A small arrow now sits on the corner of
 * such an icon; it opens the place's pages right under the icon, as smaller
 * icons, inside the folded bar. Pointing at one shows its name beside the bar.
 * The place you are on opens by itself; what someone opens or closes by hand
 * is remembered on this computer.
 */

import * as React from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";
import { cn } from "@scheniders/shared";

type Choices = Record<string, boolean>;

function readChoices(storageKey: string): Choices {
    try {
        const raw = window.localStorage.getItem(storageKey);
        if (!raw) return {};
        const parsed: unknown = JSON.parse(raw);
        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return {};
        const choices: Choices = {};
        for (const [key, value] of Object.entries(parsed)) {
            if (typeof value === "boolean") choices[key] = value;
        }
        return choices;
    } catch {
        // Storage can be off (private mode) or hold a broken value: the stacks
        // then follow the page you are on, which is the default anyway.
        return {};
    }
}

/**
 * Which stacks are open. `isOpen(place, here)`: a place someone opened or
 * closed by hand keeps that; any other place is open while you are on it.
 */
export function useRailStacks(storageKey: string) {
    const [choices, setChoices] = React.useState<Choices>({});

    React.useEffect(() => {
        setChoices(readChoices(storageKey));
    }, [storageKey]);

    const isOpen = React.useCallback((place: string, here: boolean) => choices[place] ?? here, [choices]);

    const toggle = React.useCallback(
        (place: string, nowOpen: boolean) => {
            setChoices((previous) => {
                const next = { ...previous, [place]: !nowOpen };
                try {
                    window.localStorage.setItem(storageKey, JSON.stringify(next));
                } catch {
                    // Not remembered when storage is off; the click still works.
                }
                return next;
            });
        },
        [storageKey],
    );

    return { isOpen, toggle };
}

/**
 * The small arrow on a folded icon's corner. Grey and pointing down while the
 * stack is shut; in the app's mark colour and pointing up while it is open.
 * Place it inside a `relative` box that holds the icon's link (a button may
 * not sit inside a link).
 */
export function RailStackToggle({
    open,
    onToggle,
    label,
    actionLabel,
    accent,
    className,
}: {
    open: boolean;
    onToggle: () => void;
    /** What the button says to a screen reader, in the app's language ("Show the pages under Products"). */
    label: string;
    /** The whole spoken label in the app's language; English without it. */
    actionLabel?: string;
    /** The app's mark colour (a CSS colour or var()). */
    accent: string;
    className?: string;
}) {
    return (
        <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            aria-label={actionLabel ?? (open ? `Hide the pages under ${label}` : `Show the pages under ${label}`)}
            data-rail-stack-toggle=""
            className={cn(
                // The arrow is 15px; the tap area around it is 24px, the least a finger needs.
                "absolute bottom-0 right-0 z-10 flex h-6 w-6 items-center justify-center rounded-full",
                className,
            )}
        >
            <span
                aria-hidden
                className={cn(
                    "flex h-[15px] w-[15px] items-center justify-center rounded-full ring-2 ring-[#1E1E1E] transition-colors",
                    open ? "text-[#1E1E1E]" : "bg-[#3a3a3a] text-zinc-300 hover:bg-zinc-500 hover:text-white",
                )}
                style={open ? { background: accent } : undefined}
            >
                <ChevronDown
                    className={cn("h-2.5 w-2.5 transition-transform duration-200", open && "rotate-180")}
                    strokeWidth={3}
                />
            </span>
        </button>
    );
}

/**
 * A page's name beside the folded bar while the pointer or focus is on its
 * icon. Drawn in a portal: the bar's link list scrolls, so a tip inside it
 * would be cut off at the bar's edge.
 */
export function RailTip({ label, children }: { label: string; children: React.ReactNode }) {
    const [spot, setSpot] = React.useState<{ left: number; top: number } | null>(null);
    const show = (event: React.SyntheticEvent<HTMLElement>) => {
        const box = event.currentTarget.getBoundingClientRect();
        setSpot({ left: box.right + 10, top: box.top + box.height / 2 });
    };
    const hide = () => setSpot(null);

    return (
        <span
            className="flex"
            onMouseEnter={show}
            onMouseLeave={hide}
            onFocus={show}
            onBlur={hide}
            onClick={hide}
        >
            {children}
            {spot &&
                createPortal(
                    <span
                        role="tooltip"
                        className="pointer-events-none fixed z-[100] -translate-y-1/2 whitespace-nowrap rounded-[9px] bg-[#1E1E1E] px-2.5 py-1.5 text-[13px] font-semibold text-white shadow-lg shadow-black/25 ring-1 ring-white/10"
                        style={{ left: spot.left, top: spot.top }}
                    >
                        {label}
                    </span>,
                    document.body,
                )}
        </span>
    );
}

/** The well the stack's page icons sit in, under the place's icon. */
export function RailStack({ children, label }: { children: React.ReactNode; label: string }) {
    return (
        <div
            role="group"
            aria-label={label}
            className="relative mx-auto mb-1.5 mt-0.5 flex w-12 flex-col items-center gap-0.5 rounded-[14px] bg-white/[0.045] py-1.5 before:absolute before:bottom-2.5 before:left-[3px] before:top-2.5 before:w-[2px] before:rounded-full before:bg-white/10"
        >
            {children}
        </div>
    );
}

/** The classes for one page icon in a stack: lit when it is the page you are on. */
export function railPageClass(here: boolean): string {
    return cn(
        "flex h-[34px] w-[38px] items-center justify-center rounded-[10px] transition-colors",
        here ? "bg-white/10 text-white" : "text-zinc-400 hover:bg-white/[0.06] hover:text-white",
    );
}
