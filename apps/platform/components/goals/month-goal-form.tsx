"use client";

import { useState, type ReactNode } from "react";
import { Eye } from "lucide-react";
import { Skeleton } from "@scheniders/ui/skeletons";
import { useFinancialVisibility } from "@/components/providers/financial-visibility-provider";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useMonthRun } from "@/hooks/use-month-run";
import { amountWords, shortAmount } from "@/lib/goals/amount-words";
import { MAX_MONTH_GOAL, type MonthGoal, type MonthGoalKind } from "@/lib/goals/month-goal";
import { monthPicks, salesPicks, type MonthRun } from "@/lib/goals/month-run";
import { GoalForm } from "./goal-form";
import { GoalPicks } from "./goal-picks";
import { PillSwitch } from "./pill-switch";

/** What a shop asks of a month: orders, or sales in dinars for people who may see its money. */
export function MonthGoalForm({ goal, today, switches, saving, onSave }: {
    /** The goal it has now. */
    goal: MonthGoal | null;
    today: string;
    switches: ReactNode;
    saving: boolean;
    /** Null takes the goal away. `run` is the month it was chosen over, where that is known. */
    onSave: (goal: MonthGoal | null, run: MonthRun | null) => void;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { canReveal, revealed, toggle } = useFinancialVisibility();
    const [kind, setKind] = useState<MonthGoalKind>(goal?.kind ?? "orders");
    const [amounts, setAmounts] = useState<Record<MonthGoalKind, number>>({ orders: 0, sales: 0, ...(goal && { [goal.kind]: goal.amount }) });
    const covered = kind === "sales" && !revealed;
    const { run, failed } = useMonthRun(covered ? null : kind);
    const amount = amounts[kind];
    const setAmount = (n: number) => setAmounts((all) => ({ ...all, [kind]: n }));

    const orders = run && kind === "orders" ? monthPicks(run, today) : null;
    const own = orders?.own ?? true;
    const picks = orders?.picks ?? (run && kind === "sales" ? salesPicks(run, today) : null);
    const write = (n: number) => {
        const { number, unit } = shortAmount(t, kind, n);
        return unit ? <span className="inline-flex items-baseline gap-1.5" dir={dir}>{number}<span className="text-[17px]">{unit}</span></span> : number;
    };

    return (
        <GoalForm
            title={t("month.ask")}
            hint={t(kind === "sales" ? "month.ask.sales" : own ? "month.ask.own" : "goals.ask.first")}
            switches={
                <>
                    {switches}
                    {canReveal && (
                        <PillSwitch
                            look="paper" testId="goal-kind" label={t("month.kind.which")} value={kind} onChange={setKind}
                            options={[{ id: "orders", label: t("month.kind.orders") }, { id: "sales", label: t("month.kind.sales") }]}
                        />
                    )}
                </>
            }
            cover={covered && (
                <button
                    type="button"
                    onClick={toggle}
                    data-testid="goal-reveal"
                    className="mt-4 flex h-32 w-full items-center justify-center gap-2 rounded-3xl bg-[#e8cfa6] text-[16px] font-bold text-[#1d1715] hover:bg-[#e2c594] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d91f36]"
                >
                    <Eye className="size-5" aria-hidden="true" />
                    <span dir={dir}>{t("month.reveal")}</span>
                </button>
            )}
            picks={
                picks
                    ? <GoalPicks picks={picks} say={(id) => t(own ? `month.pick.${id}` : `month.pick.first.${id}`)} write={write} chosen={amount} onPick={setAmount} />
                    : !run && !failed && <Skeleton className="h-[94px] rounded-2xl bg-[#fffdf8]/60" />
            }
            value={amount}
            onChange={setAmount}
            unit={kind === "sales" ? t("month.unit.iqd") : t("records.unit", { count: amount })}
            problem={amount > MAX_MONTH_GOAL[kind] ? t("month.tooBig", { amount: amountWords(t, kind, MAX_MONTH_GOAL[kind]) }) : null}
            saving={saving}
            onSave={() => onSave({ kind, amount }, run)}
            onRemove={goal ? () => onSave(null, null) : undefined}
        />
    );
}
