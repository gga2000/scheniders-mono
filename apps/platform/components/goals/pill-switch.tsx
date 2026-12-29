"use client";

import { useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/** `glass` lies on a coloured band, `paper` in a window. */
const LOOKS = {
    glass: { track: "h-9 bg-black/20 [--pick-bg:#ffffff]", on: "bg-white text-[#1d1715]", off: "text-white hover:bg-white/15", ring: "focus-visible:outline-white" },
    paper: { track: "h-11 bg-[var(--background)] [--pick-bg:#1d1715] dark:[--pick-bg:var(--primary)]", on: "bg-[#1d1715] text-white dark:bg-primary dark:text-primary-foreground", off: "text-muted hover:text-foreground", ring: "focus-visible:outline-[#d91f36]" },
} as const;

/** Two or three words side by side, one of them picked. */
export function PillSwitch<Id extends string>({ options, value, onChange, label, look = "glass", testId }: {
    options: readonly { id: Id; label: string }[];
    value: Id;
    onChange: (id: Id) => void;
    /** What is being picked, for screen readers. */
    label: string;
    look?: keyof typeof LOOKS;
    /** Each button is `testId-id`. */
    testId: string;
}) {
    const dir = useTextDir();
    const { track, on, off, ring } = LOOKS[look];
    return (
        <div
            role="group"
            aria-label={label}
            data-slide-pick
            className={cn("inline-flex w-fit shrink-0 rounded-full p-1 [--pick-radius:9999px]", track)}
        >
            {options.map((option) => (
                <button
                    key={option.id}
                    type="button"
                    aria-pressed={option.id === value}
                    onClick={() => onChange(option.id)}
                    data-testid={`${testId}-${option.id}`}
                    className={cn("rounded-full px-4 text-[14px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-1", ring, option.id === value ? on : off)}
                >
                    <span dir={dir}>{option.label}</span>
                </button>
            ))}
        </div>
    );
}
