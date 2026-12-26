"use client";

import type { ReactNode } from "react";
import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import { INK_EDGE, PHONE_DISPLAY } from "@/components/mobile/shell/phone-look";
import { useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { HILL_TONES } from "@scheniders/ui/hill-chart";

// The parts of the phone's Money page that its loading page has too
// (money-outline.tsx), so nothing jumps when the numbers come in.

export function MoneyPageFrame({ children }: { children: ReactNode }) {
    return <div dir={useTextDir()} data-testid="phone-money" className={cn(balooArabic.variable, balooDigits.variable, "space-y-7 px-4 pb-8 pt-1")}>{children}</div>;
}

/** The night field the profit stands on, with the sales hill under it. */
export function ProfitField({ children }: { children: ReactNode }) {
    return <section className={cn(INK_EDGE, "flex flex-col overflow-hidden rounded-[32px] text-white")} style={{ background: HILL_TONES.night.sky }}>{children}</section>;
}

/** Rows that belong together, under their name. */
export function MoneyGroup({ title, says, children }: { title: string; says?: ReactNode; children: ReactNode }) {
    return (
        <section className="space-y-2.5">
            <div className="px-1">
                <h2 className={cn(PHONE_DISPLAY, "text-[21px] font-bold leading-tight text-foreground")}>{title}</h2>
                {says && <p className="mt-0.5 text-[14px] leading-snug text-(--foreground-muted)">{says}</p>}
            </div>
            <div className="divide-y divide-(--card-border)/60 overflow-hidden rounded-[24px] bg-(--card-bg)">{children}</div>
        </section>
    );
}

export const MONEY_ROW = "flex min-h-[68px] w-full items-center gap-3 px-3.5 py-2.5 text-start text-foreground active:bg-foreground/[0.04]";
