"use client";

import { useLanguage, useTextDir } from "@/hooks/use-language";
import { goalPicks, type GoalPick } from "@/lib/goals/shop-day";
import { cn } from "@/lib/utils";
import { NUMBER_FACE } from "./number-face";

const ORDER: readonly GoalPick[] = ["normal", "higher", "strong"];

interface GoalPicksProps {
    /** The two weeks the picks come from. */
    before: readonly number[];
    onPick: (goal: number) => void;
    disabled?: boolean;
    /** The number chosen so far, in the window that has a save button. */
    chosen?: number | null;
    className?: string;
}

/** Three goals from the shop's own days, one tap each. */
export function GoalPicks({ before, onPick, disabled, chosen, className }: GoalPicksProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { picks, own } = goalPicks(before);
    return (
        <div className={cn("grid grid-cols-3 gap-3", className)}>
            {ORDER.map((id) => {
                const on = chosen === picks[id];
                return (
                    <button
                        key={id}
                        type="button"
                        disabled={disabled}
                        aria-pressed={chosen === undefined ? undefined : on}
                        onClick={() => onPick(picks[id])}
                        data-testid={`goal-pick-${id}`}
                        className={cn(
                            "grid justify-items-center gap-1 rounded-2xl px-4 py-4 text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1715] disabled:opacity-60",
                            on ? "bg-[#d91f36] text-white" : "bg-[#fffdf8] text-[#1d1715] hover:bg-white",
                        )}
                    >
                        <span className={cn("text-[40px] font-bold leading-none", NUMBER_FACE, !on && "text-[#c9252f]")}>{picks[id]}</span>
                        <span dir={dir} className="text-[13px] font-semibold">{t(own ? `goals.pick.${id}` : `goals.pick.first.${id}`)}</span>
                    </button>
                );
            })}
        </div>
    );
}
