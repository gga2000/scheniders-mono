import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface BentoCardProps {
    /** Accessible name of the region. */
    label: string;
    className?: string;
    /** Its figures were on screen already (the loading outlines): it stands there instead of fading in. */
    still?: boolean;
    children: ReactNode;
}

/**
 * Shell of a bento card: the dashboard's pastel-card surface. All cards fade in
 * together: this page is opened many times a day, so nothing on it queues up.
 */
export function BentoCard({ label, className, still = false, children }: BentoCardProps) {
    return (
        <section
            aria-label={label}
            className={cn(!still && "animate-fade-in", "pastel-card relative h-full min-w-0 overflow-hidden p-6", className)}
        >
            {children}
        </section>
    );
}
