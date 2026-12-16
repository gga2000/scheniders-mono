"use client";

import type { ReactNode } from "react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

export type OfferStep = "reward" | "scope" | "cond" | "when";

export interface HeroKpi {
    label: string;
    value: string;
    tone?: "good" | "loss" | "plain";
    testId?: string;
}

interface Props {
    scope: string;
    conds: readonly string[];
    reward: string;
    when: string;
    kpis: readonly HeroKpi[];
    /** Tapping a value in the sentence takes the merchant to its step. */
    onJump: (step: OfferStep) => void;
}

/** A dotted grid on ink: the texture the hero and the phone stage share. */
export const INK_DOTS = {
    backgroundImage: "radial-gradient(rgba(255,255,255,0.08) 1px, transparent 1.2px)",
    backgroundSize: "18px 18px",
} as const;

function Token({ step, onJump, children }: { step: OfferStep; onJump: (step: OfferStep) => void; children: ReactNode }) {
    return (
        <button
            type="button"
            onClick={() => onJump(step)}
            className="rounded-lg bg-[#EFFF00]/10 px-1.5 py-0.5 font-bold text-[#EFFF00] underline decoration-[#EFFF00]/40 decoration-dashed underline-offset-[7px] transition-colors [box-decoration-break:clone] hover:bg-[#EFFF00] hover:text-[#121212] hover:no-underline"
            data-testid={`ob-token-${step}`}
        >
            {children}
        </button>
    );
}

/**
 * The offer read back as one big sentence on ink, every value a button that
 * jumps to its step, with the numbers that matter beside it: what the shop
 * keeps, what the shopper saves, how many products it touches.
 */
export function OfferHero({ scope, conds, reward, when, kpis, onJump }: Props) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <div className="relative grid grid-cols-[minmax(0,1fr)_260px] overflow-hidden rounded-[28px] bg-[#121212] text-white" data-testid="ob-summary">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={INK_DOTS} />
            <div aria-hidden="true" className="pointer-events-none absolute -left-24 -top-32 h-80 w-80 rounded-full bg-[#EFFF00]/20 blur-[90px] motion-safe:animate-pulse" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 left-1/2 h-72 w-[36rem] rounded-full bg-[#EFFF00]/10 blur-[100px]" />

            <div className="relative flex flex-col gap-4 px-8 py-7">
                <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-white/50">
                    <span className="relative flex h-2 w-2">
                        <span className="absolute inline-flex h-full w-full rounded-full bg-[#EFFF00] opacity-60 motion-safe:animate-ping" />
                        <span className="relative inline-flex h-2 w-2 rounded-full bg-[#EFFF00]" />
                    </span>
                    {t("ob.summary")}
                </span>
                <p className="text-left text-[24px] font-medium leading-[1.9] tracking-[-0.01em] text-white/85" dir={dir} data-testid="ob-sentence">
                    {t("ob.s.when")}{" "}
                    <Token step="scope" onJump={onJump}>
                        {scope}
                    </Token>
                    {conds.map((c) => (
                        <span key={c}>
                            {" "}
                            {t("ob.s.and")}{" "}
                            <Token step="cond" onJump={onJump}>
                                {c}
                            </Token>
                        </span>
                    ))}{" "}
                    {t("ob.s.gets")}{" "}
                    <Token step="reward" onJump={onJump}>
                        {reward}
                    </Token>
                    ،{" "}
                    <Token step="when" onJump={onJump}>
                        {when}
                    </Token>
                </p>
            </div>

            <dl className="relative flex flex-col justify-center gap-5 border-l border-white/10 bg-white/[0.03] px-6 py-7 backdrop-blur-sm">
                {kpis.map((k) => (
                    <div key={k.label} className="flex flex-col gap-1">
                        <dt className="text-left text-[11px] font-semibold text-white/50" dir={dir}>
                            {k.label}
                        </dt>
                        <dd
                            className={cn(
                                "text-left text-[26px] font-black leading-none tracking-[-0.02em] tabular-nums",
                                k.tone === "good" && "text-[#5BD38A]",
                                k.tone === "loss" && "text-[#FF6B6B]",
                                (!k.tone || k.tone === "plain") && "text-white",
                            )}
                            data-testid={k.testId}
                        >
                            {k.value}
                        </dd>
                    </div>
                ))}
            </dl>
        </div>
    );
}
