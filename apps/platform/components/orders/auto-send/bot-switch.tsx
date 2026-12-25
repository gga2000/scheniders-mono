"use client";

import { cn } from "@/lib/utils";

/**
 * The panel's on/off switch: green when on, like the WhatsApp button, since
 * the app's own switch is the brand red. "sm" for the rows under the main one.
 */
export function BotSwitch({
    checked,
    onChange,
    label,
    disabled = false,
    size = "md",
}: {
    checked: boolean;
    onChange: (next: boolean) => void;
    label: string;
    disabled?: boolean;
    size?: "md" | "sm";
}) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={label}
            disabled={disabled}
            onClick={() => onChange(!checked)}
            dir="ltr"
            className={cn(
                // On a phone both are the size of a thumb, and the ::after reaches a little past them.
                "relative inline-flex shrink-0 items-center rounded-full p-[3px] transition-colors disabled:cursor-not-allowed max-md:h-8 max-md:w-[54px] max-md:after:absolute max-md:after:-inset-2",
                size === "md" ? "h-6 w-10" : "h-5 w-[34px]",
                checked ? "bg-green-600 dark:bg-green-500" : "bg-stone-300 dark:bg-white/15",
                disabled && "opacity-60",
            )}
        >
            <span
                aria-hidden="true"
                className={cn(
                    "block rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.25)] transition-transform duration-200 max-md:h-[26px] max-md:w-[26px]",
                    size === "md" ? "h-[18px] w-[18px]" : "h-[14px] w-[14px]",
                    checked && (size === "md" ? "translate-x-4 max-md:translate-x-[22px]" : "translate-x-[14px] max-md:translate-x-[22px]"),
                )}
            />
        </button>
    );
}
