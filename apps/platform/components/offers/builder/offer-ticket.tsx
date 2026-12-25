"use client";

import type { ReactNode } from "react";
import { Pencil } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

export type OfferStep = "reward" | "scope" | "cond" | "when" | "how";

export interface TicketFact {
    step: Exclude<OfferStep, "reward" | "how">;
    icon: ReactNode;
    label: string;
    /** The tile's picture: photos, a figure, a date line. */
    visual: ReactNode;
    /** One short line under the picture. */
    line: string;
    /** The step that fills this tile in, while the merchant has not reached it. */
    pending: number | null;
}

interface Props {
    rewardIcon: ReactNode;
    reward: string;
    rewardHint: string;
    facts: readonly TicketFact[];
    /** Tapping a part of the ticket takes the merchant to its step. */
    onJump: (step: OfferStep) => void;
}

/** Where the ticket tears: the yellow stub's width, narrower on smaller
 *  desktop screens so the three tiles keep their room. */
const STUB = "[--stub:220px] min-[1400px]:[--stub:260px]";

/**
 * The offer as a coupon ticket in the app's own colours: a yellow stub with
 * what the shopper gets, a torn edge, then three picture tiles for what it
 * is on, the order it needs and the days it runs, each a button to its step.
 */
export function OfferTicket({ rewardIcon, reward, rewardHint, facts, onJump }: Props) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <div
            className={cn(
                "relative grid grid-cols-[var(--stub)_minmax(0,1fr)] overflow-hidden rounded-[28px] border border-[var(--card-border)] bg-[var(--card-bg)] shadow-[0_28px_56px_-40px_rgba(30,30,30,0.45)] animate-in fade-in slide-in-from-bottom-2",
                STUB,
            )}
            data-testid="ob-summary"
        >
            <button
                type="button"
                onClick={() => onJump("reward")}
                className="@container group relative flex flex-col justify-between gap-4 overflow-hidden bg-[#EFFF00] p-5 text-left text-[#1E1E1E] transition-[filter] hover:brightness-[0.97]"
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
                <span className="relative flex flex-col gap-2.5">
                    <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#1E1E1E] text-[#EFFF00] shadow-[0_10px_24px_-12px_rgba(30,30,30,0.6)] [&_svg]:h-5 [&_svg]:w-5">
                        {rewardIcon}
                    </span>
                    <span
                        className={cn(
                            "line-clamp-2 text-left font-black leading-[1.15] tracking-[-0.02em]",
                            reward.length <= 12 ? "text-[28px]" : reward.length <= 16 ? "text-[22px]" : "text-[18px] @[210px]:text-[22px]",
                        )}
                        dir={dir}
                        data-testid="ob-sentence"
                    >
                        {reward.replace(/(\d) (د\.ع|IQD)/g, "$1\u00A0$2")}
                    </span>
                    <span className="text-left text-xs font-semibold text-[#1E1E1E]/60" dir={dir}>
                        {rewardHint}
                    </span>
                </span>
            </button>

            {/* The torn edge: a dashed line with a bite out of the top and the bottom. */}
            <span aria-hidden="true" className="pointer-events-none absolute bottom-5 top-5 left-[calc(var(--stub)_-_1px)] z-10 border-l-2 border-dashed border-[#1E1E1E]/15" />
            <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-4 left-[var(--stub)] z-10 h-8 w-8 -translate-x-1/2 rounded-full border border-[var(--card-border)] bg-[var(--background)]"
            />
            <span
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-4 left-[var(--stub)] z-10 h-8 w-8 -translate-x-1/2 rounded-full border border-[var(--card-border)] bg-[var(--background)]"
            />

            <div className="grid grid-cols-3 gap-3 p-4 ps-7">
                {facts.map((f, i) =>
                    f.pending !== null ? (
                        <div
                            key={f.step}
                            className="@container flex min-w-0 flex-col gap-3 rounded-[22px] border-2 border-dashed border-[var(--card-border)] p-4"
                            data-testid={`ob-token-${f.step}`}
                            data-pending="true"
                        >
                            <span className="flex items-center gap-2 text-muted opacity-70">
                                <span className="grid h-7 w-7 place-items-center rounded-lg bg-[var(--card-border)]/50 [&_svg]:h-3.5 [&_svg]:w-3.5">{f.icon}</span>
                                <span className="text-xs font-bold" dir={dir}>
                                    {f.label}
                                </span>
                            </span>
                            <span className="flex min-h-[52px] items-center gap-2" aria-hidden="true">
                                <span className="h-3 w-24 rounded-full bg-[var(--card-border)]/70" />
                                <span className="h-3 w-10 rounded-full bg-[var(--card-border)]/50" />
                            </span>
                            <span className="mt-auto truncate text-left text-sm font-semibold text-muted" dir={dir}>
                                {t("ob.g.pending", { n: f.pending })}
                            </span>
                        </div>
                    ) : (
                        <button
                            key={f.step}
                            type="button"
                            onClick={() => onJump(f.step)}
                            className="@container group relative flex min-w-0 flex-col gap-3 rounded-[22px] border border-[var(--card-border)] bg-[var(--background-soft)] p-4 text-left transition-[transform,border-color,background-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-[var(--ink)] hover:bg-[var(--card-bg)] hover:shadow-[0_18px_36px_-28px_rgba(30,30,30,0.55)] animate-in fade-in slide-in-from-bottom-1 dark:hover:border-[#EFFF00]"
                            style={{ animationDelay: `${80 + i * 60}ms`, animationFillMode: "both" }}
                            data-testid={`ob-token-${f.step}`}
                        >
                            <span className="flex items-center gap-2">
                                <span className="grid h-7 w-7 place-items-center rounded-lg bg-[var(--card-bg)] text-foreground shadow-[0_1px_2px_rgba(30,30,30,0.08)] [&_svg]:h-3.5 [&_svg]:w-3.5">
                                    {f.icon}
                                </span>
                                <span className="text-xs font-bold text-muted" dir={dir}>
                                    {f.label}
                                </span>
                            </span>
                            <span className="absolute right-4 top-4 flex items-center gap-1 rounded-full bg-[var(--ink)] px-2 py-0.5 text-[11px] font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100 dark:bg-[#EFFF00] dark:text-[#1E1E1E]">
                                <Pencil className="h-3 w-3" aria-hidden="true" />
                                {t("ob.f.edit")}
                            </span>
                            <span className="flex min-h-[52px] items-center">{f.visual}</span>
                            <span className="mt-auto truncate text-left text-sm font-semibold leading-5 text-muted" dir={dir} title={f.line}>
                                {f.line}
                            </span>
                        </button>
                    ),
                )}
            </div>
        </div>
    );
}
