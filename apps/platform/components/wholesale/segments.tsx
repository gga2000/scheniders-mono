import { cn } from "@/lib/utils";

interface SegmentsProps<K extends string | number> {
    label: string;
    options: readonly (readonly [K, string])[];
    value: K;
    onPick: (value: K) => void;
    disabled?: boolean;
    className?: string;
}

/** A few choices in one bar; the chosen one is dark. */
export function Segments<K extends string | number>({ label, options, value, onPick, disabled, className }: SegmentsProps<K>) {
    return (
        <div role="group" aria-label={label} className={cn("flex gap-0.5 rounded-[14px] bg-[#e7decf] dark:bg-white/[0.1] p-0.5", className)}>
            {options.map(([key, text]) => (
                <button
                    key={key} type="button" aria-pressed={key === value} disabled={disabled} onClick={() => onPick(key)}
                    className="min-h-10 min-w-0 flex-1 truncate rounded-xl px-2.5 text-sm font-bold text-foreground hover:bg-foreground/[0.07] aria-pressed:bg-foreground aria-pressed:text-(--background)"
                >
                    {text}
                </button>
            ))}
        </div>
    );
}
