"use client";

import { useCallback, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/**
 * Which folding rows of the page are open («خيارات أكثر» and the store page
 * parts share it, so a refused save can open any of them). `seen` keeps every
 * row ever opened: an option the merchant added stays in the list after it closes.
 */
export function useMoreRows(initial: readonly string[] = []) {
    const [openRows, setOpenRows] = useState<ReadonlySet<string>>(() => new Set(initial));
    const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set());
    const remember = useCallback((id: string) => setSeen((prev) => (prev.has(id) ? prev : new Set(prev).add(id))), []);
    const toggle = useCallback((id: string) => {
        remember(id);
        setOpenRows((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    }, [remember]);
    const open = useCallback((id: string) => {
        remember(id);
        setOpenRows((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
    }, [remember]);
    const close = useCallback((id: string) => {
        setOpenRows((prev) => {
            if (!prev.has(id)) return prev;
            const next = new Set(prev);
            next.delete(id);
            return next;
        });
    }, []);
    return { openRows, seen, toggle, open, close };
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
        <div id={id} className="scroll-mt-36">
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
