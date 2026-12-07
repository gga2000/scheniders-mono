"use client";

import { useCallback, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/** Which «خيارات أكثر» rows are open. Several can be open at once. */
export function useMoreRows() {
    const [openRows, setOpenRows] = useState<ReadonlySet<string>>(() => new Set());
    const toggle = useCallback((id: string) => {
        setOpenRows((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    }, []);
    const open = useCallback((id: string) => {
        setOpenRows((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
    }, []);
    return { openRows, toggle, open };
}

/** One of the list's two columns. */
export function MoreColumn({ children }: { children: React.ReactNode }) {
    return <div className="min-w-0 space-y-4">{children}</div>;
}

/** The closed list under the page: every field a merchant rarely changes, one click away. */
export function MoreOptions({ children }: { children: React.ReactNode }) {
    const { t } = useLanguage();
    return (
        <section aria-labelledby="more-options-title" className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-6 space-y-5">
            <div className="flex items-baseline gap-3">
                <h2 id="more-options-title" className="text-base font-semibold text-foreground">
                    {t("products.ed.more.title")}
                </h2>
                <span className="text-xs text-muted">{t("products.ed.more.hint")}</span>
            </div>
            {/* Two fixed columns, not a flowing grid: an opened row grows its own column and never moves a group across. */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">{children}</div>
        </section>
    );
}

export function MoreGroup({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <div className="rounded-xl bg-[var(--background)] px-4 pt-3 pb-1">
            <h3 className="text-xs font-semibold text-muted mb-1">{title}</h3>
            <div className="divide-y divide-[var(--card-border)]">{children}</div>
        </div>
    );
}

interface MoreRowProps {
    id: string;
    label: string;
    /** What the row holds today, so a closed row still answers "what is set here?". */
    value: React.ReactNode;
    open: boolean;
    onToggle: () => void;
    /** A viewer reads the row but cannot change it. */
    readOnly?: boolean;
    children: React.ReactNode;
}

export function MoreRow({ id, label, value, open, onToggle, readOnly = false, children }: MoreRowProps) {
    const textDir = useTextDir();
    const panelId = `${id}-panel`;
    return (
        <div id={id} className="scroll-mt-28">
            <button
                type="button"
                onClick={onToggle}
                aria-expanded={open}
                aria-controls={panelId}
                className="w-full flex items-center gap-3 py-2.5 text-left text-sm hover:text-foreground transition-colors"
            >
                {/* The label is copy (an Arabic line holding "SKU" must run right to left); the
                    value is data in either script. ml-auto, not ms-auto: under dir the start side flips. */}
                <span dir={textDir} className="font-medium text-foreground shrink-0">{label}</span>
                <span dir="auto" className="ml-auto min-w-0 truncate text-right text-[13px] text-muted">{value}</span>
                <ChevronDown className={cn("w-4 h-4 shrink-0 text-muted transition-transform", open && "rotate-180")} />
            </button>
            {open && (
                // The row's own toggle stays outside: a disabled fieldset would lock it too.
                <fieldset id={panelId} disabled={readOnly} className="min-w-0 pb-4 pt-1 space-y-4">
                    {children}
                </fieldset>
            )}
        </div>
    );
}
