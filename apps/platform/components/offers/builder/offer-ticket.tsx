"use client";

import type { ReactNode } from "react";
import { Pencil } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

export type OfferStep = "reward" | "scope" | "cond" | "when";

export interface HeroKpi {
    label: string;
    value: string;
    tone?: "good" | "loss" | "plain";
    testId?: string;
}

export interface TicketFact {
    step: Exclude<OfferStep, "reward">;
    icon: ReactNode;
    label: string;
    value: string;
    muted?: boolean;
}

interface Props {
    rewardIcon: ReactNode;
    reward: string;
    rewardHint: string;
    facts: readonly TicketFact[];
    kpis: readonly HeroKpi[];
    /** Tapping a part of the ticket takes the merchant to its step. */
    onJump: (step: OfferStep) => void;
}

/** Where the ticket tears: the yellow stub's width. */
const STUB = 260;

/**
 * The offer as a coupon ticket in the app's own colours: a yellow stub with
 * what the shopper gets, a torn edge, then what it is on, the condition and
 * the dates, each a button to its step, and the numbers that matter at the
 * end: what the shop keeps, what the shopper saves, how many products.
 */
export function OfferTicket({ rewardIcon, reward, rewardHint, facts, kpis, onJump }: Props) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <div
            className="relative grid overflow-hidden rounded-[28px] border border-[var(--card-border)] bg-[var(--card-bg)] shadow-[0_28px_56px_-40px_rgba(30,30,30,0.45)] animate-in fade-in slide-in-from-bottom-2"
            style={{ gridTemplateColumns: `${STUB}px minmax(0,1fr)` }}
            data-testid="ob-summary"
        >
            <button
                type="button"
                onClick={() => onJump("reward")}
                className="group relative flex flex-col justify-between gap-6 overflow-hidden bg-[#EFFF00] p-6 text-left text-[#1E1E1E] transition-[filter] hover:brightness-[0.97]"
                data-testid="ob-token-reward"
            >
                <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{ backgroundImage: "repeating-linear-gradient(135deg, rgba(30,30,30,0.05) 0 2px, transparent 2px 14px)" }}
                />
                <span className="relative flex items-center justify-between">
                    <span className="rounded-full bg-[#1E1E1E] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#EFFF00]">{t("ob.summary")}</span>
                    <Pencil className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-60" aria-hidden="true" />
                </span>
                <span className="relative flex flex-col gap-3">
                    <span className="grid h-14 w-14 place-items-center rounded-2xl bg-[#1E1E1E] text-[#EFFF00] shadow-[0_10px_24px_-12px_rgba(30,30,30,0.6)] [&_svg]:h-6 [&_svg]:w-6">
                        {rewardIcon}
                    </span>
                    <span className="text-left text-[30px] font-black leading-[1.15] tracking-[-0.02em]" dir={dir} data-testid="ob-sentence">
                        {reward}
                    </span>
                    <span className="text-left text-xs font-semibold text-[#1E1E1E]/60" dir={dir}>
                        {rewardHint}
                    </span>
                </span>
            </button>

            {/* The torn edge: a dashed line with a bite out of the top and the bottom. */}
            <span aria-hidden="true" className="pointer-events-none absolute bottom-6 top-6 z-10 border-l-2 border-dashed border-[#1E1E1E]/15" style={{ left: STUB - 1 }} />
            <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-4 z-10 h-8 w-8 -translate-x-1/2 rounded-full border border-[var(--card-border)] bg-[var(--background)]"
                style={{ left: STUB }}
            />
            <span
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-4 z-10 h-8 w-8 -translate-x-1/2 rounded-full border border-[var(--card-border)] bg-[var(--background)]"
                style={{ left: STUB }}
            />

            <div className="flex min-w-0 flex-col">
                <div className="grid flex-1 grid-cols-3 gap-2 px-5 pb-3 pt-5">
                    {facts.map((f, i) => (
                        <button
                            key={f.step}
                            type="button"
                            onClick={() => onJump(f.step)}
                            className="group relative flex flex-col gap-3 rounded-2xl p-4 text-left transition-colors hover:bg-[var(--background-soft)] animate-in fade-in slide-in-from-bottom-1"
                            style={{ animationDelay: `${80 + i * 60}ms`, animationFillMode: "both" }}
                            data-testid={`ob-token-${f.step}`}
                        >
                            <span className="flex items-center justify-between">
                                <span className="flex items-center gap-2">
                                    <span className="grid h-8 w-8 place-items-center rounded-xl bg-[var(--card-border)]/50 text-foreground [&_svg]:h-4 [&_svg]:w-4">{f.icon}</span>
                                    <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted" dir={dir}>
                                        {f.label}
                                    </span>
                                </span>
                                <span className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-[var(--card-bg)] px-2 py-0.5 text-[11px] font-semibold text-muted opacity-0 shadow-sm transition-opacity group-hover:opacity-100">
                                    <Pencil className="h-3 w-3" aria-hidden="true" />
                                    {t("ob.f.edit")}
                                </span>
                            </span>
                            <span className={cn("text-left text-lg font-bold leading-snug", f.muted ? "text-muted" : "text-foreground")} dir={dir}>
                                {f.value}
                            </span>
                            <span aria-hidden="true" className="mt-auto h-1 w-10 rounded-full bg-[#EFFF00] transition-[width] duration-300 group-hover:w-16" />
                        </button>
                    ))}
                </div>

                <dl className="grid grid-cols-3 gap-2 border-t border-dashed border-[var(--card-border)] bg-[var(--background-soft)] px-9 py-4">
                    {kpis.map((k) => (
                        <div key={k.label} className="flex flex-col gap-1">
                            <dt className="text-left text-[11px] font-semibold text-muted" dir={dir}>
                                {k.label}
                            </dt>
                            <dd
                                className={cn(
                                    "text-left text-[22px] font-black leading-none tracking-[-0.02em] tabular-nums",
                                    k.tone === "good" && "text-[#17803D] dark:text-[#5BD38A]",
                                    k.tone === "loss" && "text-[#E5243B]",
                                )}
                                data-testid={k.testId}
                            >
                                {k.value}
                            </dd>
                        </div>
                    ))}
                </dl>
            </div>
        </div>
    );
}
