"use client";

import { Check } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

export interface GuideTrackStep {
    key: string;
    label: string;
    state: "done" | "now" | "todo";
    /** Shows this step again. Left out for the step on the card, and for steps not reached yet. */
    onOpen?: () => void;
}

/**
 * The steps of the card's phase as a row of bars across its top (Ali, 29 Nov:
 * a clearer card, and a way back). A finished step is white and opens again
 * on a tap; the step on the card fills red as its fields are walked.
 */
export function GuideTrack({
    steps,
    fill = 0,
    labels,
}: {
    steps: readonly GuideTrackStep[];
    /** How far into the step on the card the merchant is, 0 to 1. */
    fill?: number;
    /** Names under the bars; a long phase shows bars only and names the step in the heading. */
    labels: boolean;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <ol
            aria-label={t("guide.track")}
            data-testid="merchant-guide-track"
            className="grid gap-1.5"
            style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
        >
            {steps.map((step) => {
                const width = step.state === "done" ? 1 : step.state === "now" ? Math.max(0.12, Math.min(1, fill)) : 0;
                const body = (
                    <>
                        <span className={cn("relative block h-1 overflow-hidden rounded-full", step.state === "now" ? "bg-[#E5243B]/25" : "bg-white/15")}>
                            <span
                                className={cn(
                                    "absolute inset-y-0 left-0 rounded-full transition-[width] duration-500 ease-out",
                                    step.state === "done" ? "bg-white" : "bg-[#E5243B]",
                                )}
                                style={{ width: `${width * 100}%` }}
                            />
                        </span>
                        {labels && (
                            // Lined up with the start of its bar, like the app's other text.
                            <span
                                className={cn(
                                    "flex items-start gap-1 text-left text-[11px] leading-snug",
                                    step.state === "now" ? "font-bold text-white" : step.state === "done" ? "text-neutral-200" : "text-neutral-500",
                                )}
                            >
                                {step.state === "done" && <Check className="mt-0.5 h-3 w-3 shrink-0 text-[#E5243B]" aria-hidden="true" />}
                                <span
                                    dir={dir}
                                    className={cn("min-w-0", step.onOpen && "underline decoration-white/30 underline-offset-[3px] group-hover:decoration-white")}
                                >
                                    {step.label}
                                </span>
                            </span>
                        )}
                    </>
                );
                return (
                    <li key={step.key} data-testid={`merchant-guide-track-${step.key}`} data-state={step.state} className="min-w-0">
                        {step.onOpen ? (
                            <button
                                type="button"
                                onClick={step.onOpen}
                                aria-label={t("guide.track.open", { step: step.label })}
                                title={t("guide.track.open", { step: step.label })}
                                className="group grid w-full gap-1.5 rounded-md py-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5243B]"
                            >
                                {body}
                            </button>
                        ) : (
                            <div className="grid gap-1.5 py-1" aria-current={step.state === "now" ? "step" : undefined} title={labels ? undefined : step.label}>
                                {body}
                            </div>
                        )}
                    </li>
                );
            })}
        </ol>
    );
}
