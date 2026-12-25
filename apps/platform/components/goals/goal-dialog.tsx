"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@scheniders/ui/dialog";
import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { goalPicks, MAX_DAILY_GOAL, type ShopDay } from "@/lib/goals/shop-day";
import { latinDigitsValue } from "@/lib/latin-digits-input";
import { cn } from "@/lib/utils";
import { GoalPicks } from "./goal-picks";
import { NUMBER_FACE } from "./number-face";

interface GoalDialogProps {
    day: ShopDay;
    saving: boolean;
    onSave: (goal: number | null) => void;
    onClose: () => void;
}

/** Choose the day's goal: one of three from the shop's own days, or any number. */
export function GoalDialog({ day, saving, onSave, onClose }: GoalDialogProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [typed, setTyped] = useState(day.goal === null ? "" : String(day.goal));
    const goal = typed === "" ? null : Number(typed);
    const tooBig = goal !== null && goal > MAX_DAILY_GOAL;

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className={cn("md:max-w-[560px]", balooArabic.variable, balooDigits.variable)}>
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (goal && !tooBig && !saving) onSave(goal);
                    }}
                >
                    <div className="pr-10 text-left" dir={dir}>
                        <DialogTitle className={cn("text-[30px] font-bold leading-tight text-foreground", NUMBER_FACE)}>{t("goals.ask")}</DialogTitle>
                        <DialogDescription className="text-[15px] text-muted">
                            {t(goalPicks(day.before).own ? "goals.ask.own" : "goals.ask.first")}
                        </DialogDescription>
                    </div>
                    <div className="mt-5 rounded-3xl bg-[#e8cfa6] p-4">
                        <GoalPicks before={day.before} chosen={goal} onPick={(n) => setTyped(String(n))} />
                    </div>
                    <label className="mt-5 block text-left" dir={dir}>
                        <span className="text-[14px] font-semibold text-foreground">{t("goals.type")}</span>
                        <input
                            inputMode="numeric"
                            autoComplete="off"
                            value={typed}
                            onChange={(e) => setTyped(latinDigitsValue(e).replace(/\D/g, "").replace(/^0+/, "").slice(0, 6))}
                            aria-invalid={tooBig}
                            data-testid="goal-input"
                            className={cn("mt-1.5 h-14 w-full rounded-2xl border border-[var(--card-border)] bg-[var(--background)] px-4 text-left text-[26px] font-bold text-foreground outline-none focus:border-[#d91f36]", NUMBER_FACE)}
                        />
                        {tooBig && <span className="mt-1.5 block text-[14px] text-rose-700 dark:text-rose-300">{t("goals.tooBig", { count: MAX_DAILY_GOAL })}</span>}
                    </label>
                    <div className="mt-6 flex items-center gap-3">
                        <button
                            type="submit"
                            disabled={!goal || tooBig || saving}
                            data-testid="goal-save"
                            className="h-12 rounded-full bg-[#d91f36] px-7 text-[16px] font-bold text-white hover:bg-[#c01a30] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d91f36] disabled:opacity-50"
                        >
                            {t("goals.save")}
                        </button>
                        {day.goal !== null && (
                            <button
                                type="button"
                                disabled={saving}
                                onClick={() => onSave(null)}
                                data-testid="goal-remove"
                                className="h-12 rounded-full px-5 text-[15px] font-semibold text-muted hover:bg-[var(--background)] hover:text-foreground"
                            >
                                {t("goals.remove")}
                            </button>
                        )}
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}
