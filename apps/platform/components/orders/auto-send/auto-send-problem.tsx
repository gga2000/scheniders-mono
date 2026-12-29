"use client";

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { usePlayApp } from "@/hooks/use-play-app";
import type { AutoSendProblem } from "@/lib/auto-send-health";

/** Where each problem's button goes; none for the ones only Fermi's team fixes. */
const ACTION: Partial<Record<AutoSendProblem, { href: string; label: string }>> = {
    wallet_empty: { href: "/settings?section=billing&pay=1", label: "orders.bot.action.topUp" },
    trial_cap: { href: "/settings?section=billing", label: "orders.bot.action.plans" },
};

/**
 * The amber box under the main switch when the switch is on but nothing is
 * going out: why, in one sentence, and the button that fixes it. The Play
 * copy of the app pays for nothing, so it gets the sentence alone.
 */
export function AutoSendProblemBox({ problem, failedInRow, onAction }: { problem: AutoSendProblem; failedInRow: number; onAction: () => void }) {
    const { t } = useLanguage();
    const playApp = usePlayApp();
    const action = playApp ? undefined : ACTION[problem];
    return (
        <div role="status" data-testid="auto-send-problem" className="mx-[18px] mb-3 flex items-start gap-2.5 rounded-xl bg-amber-50 px-3 py-2.5 dark:bg-amber-500/10">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold leading-snug text-amber-900 max-md:text-[15px] dark:text-amber-200">
                    {t(`orders.bot.problem.${problem}`, { count: failedInRow })}
                </p>
                {action && (
                    <Link
                        href={action.href}
                        onClick={onAction}
                        className="mt-2 inline-flex h-7 items-center rounded-lg bg-amber-600 px-3 text-[12.5px] font-bold text-white hover:bg-amber-700 max-md:h-11 max-md:rounded-full max-md:px-5 max-md:text-[15px]"
                    >
                        {t(action.label)}
                    </Link>
                )}
            </div>
        </div>
    );
}
