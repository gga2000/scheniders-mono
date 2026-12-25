"use client";

import type { ReactNode } from "react";
import { DialogDescription, DialogTitle } from "@scheniders/ui/dialog";
import { IqdInput } from "@/components/products/editor/iqd-input";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { NUMBER_FACE } from "./number-face";

interface GoalFormProps {
    title: string;
    hint: string;
    /** Day or month, orders or sales. */
    switches: ReactNode;
    /** In place of the numbers, while the shop's money is covered. */
    cover?: ReactNode;
    /** The ready goals, on their sand. */
    picks: ReactNode;
    /** The number written so far; 0 is none. */
    value: number;
    onChange: (value: number) => void;
    /** What the number counts: «طلب», «د.ع». */
    unit: string;
    /** Why the number cannot be saved, in words. */
    problem: string | null;
    saving: boolean;
    onSave: () => void;
    /** Left out while there is no goal to take away. */
    onRemove?: () => void;
}

/** Choosing a goal: one of the ready ones, or any number. */
export function GoalForm({ title, hint, switches, cover, picks, value, onChange, unit, problem, saving, onSave, onRemove }: GoalFormProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <form
            onSubmit={(e) => {
                e.preventDefault();
                if (value > 0 && !problem && !saving) onSave();
            }}
        >
            <div className="pr-10 text-left" dir={dir}>
                <DialogTitle className={cn("text-[30px] font-bold leading-tight text-foreground", NUMBER_FACE)}>{title}</DialogTitle>
                <DialogDescription className="text-[15px] text-muted">{hint}</DialogDescription>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">{switches}</div>
            {cover || (
                <>
                    {picks && <div className="mt-4 rounded-3xl bg-[#e8cfa6] p-4">{picks}</div>}
                    <label className="mt-5 block text-left" dir={dir} data-testid="goal-input">
                        <span className="text-[14px] font-semibold text-foreground">{t("goals.type")}</span>
                        <span className="mt-1.5 flex h-14 items-center gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--background)] px-4 focus-within:border-[#d91f36]" dir="ltr">
                            <IqdInput
                                value={value}
                                onChange={onChange}
                                placeholder=""
                                aria-invalid={problem !== null}
                                className={cn("h-full min-w-0 flex-1 bg-transparent text-left text-[26px] font-bold text-foreground outline-none", NUMBER_FACE)}
                            />
                            <span dir={dir} className="shrink-0 text-[15px] font-semibold text-muted">{unit}</span>
                        </span>
                        {problem && <span className="mt-1.5 block text-[14px] text-rose-700 dark:text-rose-300">{problem}</span>}
                    </label>
                    <div className="mt-6 flex items-center gap-3">
                        <button
                            type="submit"
                            disabled={value === 0 || problem !== null || saving}
                            data-testid="goal-save"
                            className="h-12 rounded-full bg-[#d91f36] px-7 text-[16px] font-bold text-white hover:bg-[#c01a30] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d91f36] disabled:opacity-50"
                        >
                            {t("goals.save")}
                        </button>
                        {onRemove && (
                            <button
                                type="button"
                                disabled={saving}
                                onClick={onRemove}
                                data-testid="goal-remove"
                                className="h-12 rounded-full px-5 text-[15px] font-semibold text-muted hover:bg-[var(--background)] hover:text-foreground"
                            >
                                {t("goals.remove")}
                            </button>
                        )}
                    </div>
                </>
            )}
        </form>
    );
}
