import { cn } from "@/lib/utils";

/** A number on a menu button: something came in and waits there. Each new one lands with a pop. */
export function NavCount({ count, words, collapsed, testId }: { count: number; words: string; collapsed: boolean; testId: string }) {
    if (count === 0) return null;
    return (
        <span
            key={count}
            data-testid={testId}
            className={cn(
                "animate-pop-in absolute grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#d91f36] px-1 text-[11px] font-bold leading-none text-white tabular-nums ring-2 ring-[#1E1E1E]",
                collapsed ? "right-2 top-0.5" : "right-3 top-1/2 -mt-[9px]",
            )}
        >
            <span aria-hidden="true">{count > 99 ? "99+" : count}</span>
            <span className="sr-only">{words}</span>
        </span>
    );
}
