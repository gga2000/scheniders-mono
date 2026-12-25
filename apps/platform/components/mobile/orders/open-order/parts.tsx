"use client";

import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { PHONE_DISPLAY } from "@/components/mobile/shell/phone-look";

/** Digits in the display face; the element needs `balooDigits.variable` on a parent. */
export const BIG_DIGITS = "font-[family-name:var(--font-fermi-digits),var(--font-geist-sans)] tabular-nums";

interface OrderSectionProps extends Omit<ComponentPropsWithoutRef<"section">, "title"> {
    title?: ReactNode;
    /** At the end of the title's line: a count, a button. */
    aside?: ReactNode;
}

/** One part of the open order. The parts share one white page, a hairline apart. */
export function OrderSection({ title, aside, className, children, ...props }: OrderSectionProps) {
    return (
        <section className={cn("border-t border-[var(--card-border)] px-5 py-5 first-of-type:border-t-0", className)} {...props}>
            {title && (
                <header className="mb-3 flex min-h-[32px] items-center justify-between gap-3">
                    <h3 className={cn(PHONE_DISPLAY, "text-[20px] font-bold leading-none tracking-normal text-foreground")}>{title}</h3>
                    {aside}
                </header>
            )}
            {children}
        </section>
    );
}

/** A round button on the page: call, copy, open. */
export function RoundAction({ className, ...props }: ComponentPropsWithoutRef<"button">) {
    return (
        <button
            type="button"
            className={cn("grid h-12 w-12 shrink-0 place-items-center rounded-full bg-foreground/[0.06] text-foreground active:scale-95 disabled:opacity-40 [&_svg]:h-5 [&_svg]:w-5", className)}
            {...props}
        />
    );
}

/** One line of the details: what it is, then what it says. */
export function FactRow({ label, children }: { label: ReactNode; children: ReactNode }) {
    return (
        <div className="flex min-h-[52px] items-center justify-between gap-4 border-t border-[var(--card-border)] py-2 first:border-t-0">
            <dt className="shrink-0 text-[15px] text-[var(--foreground-muted)]">{label}</dt>
            <dd className="min-w-0 text-end text-[16px] font-semibold text-foreground">{children}</dd>
        </div>
    );
}
