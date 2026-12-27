"use client";

import type { ReactNode } from "react";
import { cn, formatCount } from "@/lib/utils";
import { CHOSEN } from "./pick-tick";

interface LookFilmProps {
    /** Its example; it fills a square. */
    children: ReactNode;
    /** Said in full, where the name on it is short. */
    label: string;
    name: string;
    /** In IQD. Left out where the choice itself costs nothing. */
    fee?: number;
    on: boolean;
    onPick: () => void;
}

/** One look to choose, on an example. */
export function LookFilm({ children, label, name, fee, on, onPick }: LookFilmProps) {
    return (
        <button type="button" role="radio" aria-checked={on} aria-label={label} onClick={onPick} className="group w-[84px] shrink-0 text-center lg:w-auto">
            <span className={cn("relative block aspect-square overflow-hidden rounded-[22px] bg-foreground/8", on && CHOSEN)}>{children}</span>
            <span className={cn("mt-2.5 block text-[14px] leading-tight text-foreground", on ? "font-bold" : "font-medium group-hover:underline")}>{name}</span>
            {fee !== undefined && fee > 0 && <bdi className="block text-[13px] tabular-nums text-[var(--foreground-muted)]">{formatCount(fee)}</bdi>}
        </button>
    );
}

/** The looks in one line that slides on a phone, and side by side beside the picture on a computer. */
export function LookFilms({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div role="radiogroup" aria-label={label} className="-mx-4 flex gap-3.5 overflow-x-auto scroll-px-4 px-4 pb-1 pt-2 scrollbar-hide lg:mx-0 lg:grid lg:grid-cols-4 lg:gap-x-4 lg:gap-y-4 lg:overflow-visible lg:px-1.5">
            {children}
        </div>
    );
}
