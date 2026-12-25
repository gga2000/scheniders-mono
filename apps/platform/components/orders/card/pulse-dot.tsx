import { cn } from "@/lib/utils";

/** A small dot that beats: something here waits for a person. Colour comes from the text around it. */
export function PulseDot({ className }: { className?: string }) {
    return (
        <span aria-hidden="true" className={cn("relative inline-flex h-2 w-2 shrink-0", className)}>
            <span className="absolute inset-0 animate-ping rounded-full bg-current opacity-60" />
            <span className="relative h-full w-full rounded-full bg-current" />
        </span>
    );
}
