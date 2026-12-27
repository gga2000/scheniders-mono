"use client";

import { useLanguage, useTextDir } from "@/hooks/use-language";
import { runMarks, type OrderRun, type RunMark } from "@/lib/orders/order-run";
import { cn } from "@/lib/utils";

/** More orders than this are one line: their marks would be too thin to tell apart. */
const MAX_MARKS = 20;

const MARK: Record<RunMark, string> = {
    answered: "bg-white",
    open: "bg-white",
    aside: "bg-white/45",
    left: "bg-white/20",
};

/** Where the open order stands among the ones waiting, over its header. Nothing for a run of one. */
export function RunProgress({ run }: { run: OrderRun }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const total = run.ids.length;
    if (total < 2 || run.openId === null) return null;

    const position = run.ids.indexOf(run.openId) + 1;
    return (
        <div dir={dir} data-testid="phone-run-progress" className="mt-3 flex items-center gap-3 px-1">
            <span className="shrink-0 text-[15px] font-bold leading-none tabular-nums text-white">{t("phone.run.position", { n: position, total })}</span>
            <span aria-hidden="true" className="flex min-w-0 flex-1 gap-1">
                {total > MAX_MARKS ? (
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/20">
                        <span className="block h-full rounded-full bg-white" style={{ width: `${(position / total) * 100}%` }} />
                    </span>
                ) : (
                    runMarks(run).map((mark, index) => (
                        <span key={run.ids[index]} data-mark={mark} className={cn("h-1.5 min-w-0 flex-1 rounded-full", MARK[mark])} />
                    ))
                )}
            </span>
        </div>
    );
}
