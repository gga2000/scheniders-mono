import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/** The mark on a photo that can be picked: a black tick in a white ring, or an empty circle. On photos of every colour, so it looks the same in the dark. */
export function PickTick({ on, className }: { on: boolean; className?: string }) {
    return (
        <span aria-hidden className={cn("grid h-7 w-7 place-items-center rounded-full border-2", on ? "border-white bg-[#1d1715] text-white" : "border-[#1d1715] bg-white/75", className)}>
            {on && <Check className="h-4 w-4 animate-pop-in" strokeWidth={3} />}
        </span>
    );
}

/** Around the one that is chosen out of several looks. */
export const CHOSEN = "ring-[3px] ring-foreground ring-offset-[3px] ring-offset-[var(--background)]";
