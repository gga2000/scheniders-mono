"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { PhoneLine, phoneRow } from "./phone-line";

export interface PhonePill {
    id: string;
    label: string;
    icon?: ReactNode;
    /** Colours of the icon's tile. */
    tile?: string;
    /** Null or zero: no number. */
    count: number | null;
    /** The number asks for someone: red, not quiet. */
    calls?: boolean;
    on: boolean;
    /** Not known yet whether it belongs in the row: while the page opens it waits for the first text to name it. */
    unsure?: boolean;
    pick: () => void;
}

interface PhonePillsProps {
    pills: PhonePill[];
    /**
     * The page is opening: which pill is lit and what each counts come with the
     * first text, as the entry `tab-<id>` (lib/boot/first-phone.ts).
     */
    opening?: boolean;
    /** What the row lies on: the grey page, or a white sheet. */
    on?: "page" | "sheet";
    className?: string;
    "data-testid"?: string;
    "data-guide"?: string;
}

const LIT = "bg-foreground text-background";
const UNLIT = { page: "bg-[var(--card-bg)] text-foreground", sheet: "bg-foreground/[0.06] text-foreground" };
/** While the page opens: lit or not as the first text says, whatever the pill is so far. */
const FIRST_LOOK = "data-[filled=on]:bg-foreground data-[filled=on]:text-background data-[filled=off]:bg-[var(--card-bg)] data-[filled=off]:text-foreground";

/** What picks a phone's list: one row of pills under the thumb, swiped sideways. */
export function PhonePills({ pills, opening = false, on = "page", className, ...marks }: PhonePillsProps) {
    // The picked one is brought to the middle, so the ones beside it can be reached.
    const row = useRef<HTMLDivElement>(null);
    const picked = pills.find((pill) => pill.on)?.id;
    const centred = useRef(false);
    useEffect(() => {
        const pill = row.current?.querySelector<HTMLElement>("[aria-pressed=true]");
        if (!row.current || !pill) return;
        row.current.scrollTo({ left: pill.offsetLeft - (row.current.clientWidth - pill.offsetWidth) / 2, behavior: centred.current ? "smooth" : "instant" });
        centred.current = true;
    }, [picked]);

    return (
        <div ref={row} {...marks} className={cn("scrollbar-hide relative flex gap-2 overflow-x-auto overscroll-x-contain px-4 py-2", className)}>
            {pills.map((pill) => (
                <button
                    key={pill.id}
                    type="button"
                    onClick={pill.pick}
                    aria-pressed={pill.on}
                    data-chip={pill.id}
                    data-chip-count={pill.count ?? undefined}
                    {...(opening && phoneRow(`tab-${pill.id}`))}
                    className={cn(
                        "flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full pe-4 text-[15px] font-bold transition-colors duration-150 active:scale-[0.97]",
                        pill.icon ? "ps-1.5" : "ps-4",
                        pill.on ? LIT : UNLIT[on],
                        opening && FIRST_LOOK,
                        opening && pill.unsure && "not-data-filled:hidden",
                    )}
                >
                    {pill.icon && <span aria-hidden="true" className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-full border-0!", pill.tile)}>{pill.icon}</span>}
                    {pill.label}
                    {opening ? (
                        <PhoneLine field="count" className="tabular-nums in-data-[filled=on]:opacity-75 in-data-[filled=off]:text-[var(--foreground-muted)]" />
                    ) : Boolean(pill.count) && (
                        <span
                            className={cn(
                                "tabular-nums",
                                pill.calls ? "grid h-6 min-w-6 place-items-center rounded-full bg-[#d91f36] px-1.5 text-[13px] leading-none text-white"
                                : pill.on ? "opacity-75"
                                : "text-[var(--foreground-muted)]",
                            )}
                        >
                            {pill.count}
                        </span>
                    )}
                </button>
            ))}
        </div>
    );
}

/** What a phone's list is narrowed to, over the list itself: a tap drops it. */
export function PhoneDropPill({ label, onDrop }: { label: string; onDrop: () => void }) {
    const { t } = useLanguage();
    return (
        <button
            type="button"
            onClick={onDrop}
            aria-label={t("phone.pill.drop", { name: label })}
            className="flex h-10 max-w-full items-center gap-1.5 rounded-full border border-foreground/15 pe-3 ps-4 text-[14px] font-bold text-foreground active:bg-foreground/[0.06]"
        >
            <span className="truncate">{label}</span>
            <X className="h-4 w-4 shrink-0 text-[var(--foreground-muted)]" aria-hidden="true" />
        </button>
    );
}
