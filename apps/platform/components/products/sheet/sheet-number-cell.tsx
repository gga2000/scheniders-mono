"use client";

import Link from "next/link";
import { IqdInput } from "@/components/products/editor/iqd-input";
import { cn, formatCount } from "@/lib/utils";

interface SheetNumberCellProps {
    /** "price:12": how the sheet finds the cell to move to. */
    cell: string;
    label: string;
    value: number;
    /** The saved value, only when another one was typed over it. */
    was: number | undefined;
    /** Shown instead of a box when this cell can't be typed in here. */
    locked: string | null;
    /** Where a locked number is changed instead. */
    href: string | null;
    note?: string | null;
    placeholder?: string;
    /** An empty box means 0 here (stock), so it shows 0. */
    zero?: boolean;
    invalid?: boolean;
    onChange: (value: number) => void;
}

/** One number of the sheet. Typed over, it turns yellow and keeps the old number beside it. */
export function SheetNumberCell({ cell, label, value, was, locked, href, note, placeholder, zero = false, invalid = false, onChange }: SheetNumberCellProps) {
    const under = note && (
        <bdi className="truncate text-[11px] font-medium leading-tight text-muted" title={note}>
            {note}
        </bdi>
    );
    if (locked !== null) {
        const number = <span className="text-[15px] font-semibold tabular-nums text-foreground/80">{locked}</span>;
        return href ? (
            <Link href={href} className="flex min-w-0 flex-col justify-center px-4 text-left hover:bg-[var(--background)] hover:underline">
                {number}
                {under}
            </Link>
        ) : (
            <span className="flex min-w-0 flex-col justify-center px-4 text-left">
                {number}
                {under}
            </span>
        );
    }
    const changed = was !== undefined;
    return (
        <label
            data-cell={cell}
            className={cn(
                "relative flex min-w-0 cursor-text flex-col justify-center px-4 focus-within:z-[1] focus-within:ring-2 focus-within:ring-inset focus-within:ring-[var(--ink)] dark:focus-within:ring-[#EFFF00]",
                changed ? "bg-[#EFFF00] text-[#121212] dark:focus-within:ring-white" : "hover:bg-[var(--background)]",
                invalid && "bg-[#E5243B]/12 text-foreground",
            )}
        >
            <span className="flex items-baseline gap-2">
                <IqdInput
                    value={value}
                    onChange={onChange}
                    aria-label={label}
                    aria-invalid={invalid}
                    placeholder={zero ? "0" : (placeholder ?? "")}
                    className="w-full min-w-0 flex-1 bg-transparent text-[15px] font-bold tabular-nums outline-none! placeholder:text-left placeholder:font-medium placeholder:text-muted-foreground"
                />
                {changed && was > 0 && <s className={cn("shrink-0 text-xs font-medium tabular-nums", invalid ? "text-muted" : "text-[#121212]/60")}>{formatCount(was)}</s>}
            </span>
            {under && !changed && under}
        </label>
    );
}
