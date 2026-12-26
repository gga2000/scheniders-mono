"use client";

import { BadgeCheck } from "lucide-react";
import { cn } from "@/lib/utils";

/** Marks (or unmarks) one slot as the number the customer asked to be contacted on. */
export function DesignateWhatsAppButton({
    active,
    disabled,
    onClick,
    title,
}: {
    active: boolean;
    disabled?: boolean;
    onClick: () => void;
    title: string;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            className={cn(
                "h-9 w-9 flex-shrink-0 rounded-lg border transition-all flex items-center justify-center max-md:h-[52px] max-md:w-[52px] max-md:rounded-[16px]",
                disabled
                    ? "border-[var(--card-border)] bg-gray-100 text-gray-400 cursor-not-allowed dark:bg-white/5 dark:text-white/30"
                    : active
                        ? "border-emerald-500 bg-emerald-500 text-white hover:bg-emerald-600"
                        : "border-[var(--card-border)] bg-[var(--background)] text-muted hover:border-emerald-400 hover:text-emerald-600",
            )}
            title={title}
            aria-pressed={active}
        >
            <BadgeCheck className="h-4 w-4 max-md:h-5 max-md:w-5" />
        </button>
    );
}
