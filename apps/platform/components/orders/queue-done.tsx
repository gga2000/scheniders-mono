"use client";

import { CheckCircle2 } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";

interface QueueDoneProps {
    title: string;
    hint: string;
    onBack: () => void;
}

/** A work list (a Prime queue, the orders waiting from before today) with nothing left in it, and the way back. */
export function QueueDone({ title, hint, onBack }: QueueDoneProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <div className="flex flex-col items-center justify-center gap-3 px-8 py-16 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E3F2E9] text-[#165C39] dark:bg-emerald-400/10 dark:text-emerald-300">
                <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
            </span>
            <h3 dir={dir} className="text-lg font-bold text-foreground">{title}</h3>
            <p dir={dir} className="max-w-sm text-sm text-muted">{hint}</p>
            <button
                type="button"
                onClick={onBack}
                className="mt-1 rounded-full border border-[var(--card-border)] px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-black/[0.03] dark:hover:bg-white/5"
            >
                {t("orders.primeQueue.backToList")}
            </button>
        </div>
    );
}
