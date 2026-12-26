"use client";

// «يحتاجك»: the few things that need someone, on top of the bell and the
// history drawer. Each line says what is wrong now and holds the one button
// that fixes it; it leaves when the thing is fixed (the database checks stock,
// Prime parcels, the wallet and waiting orders live), or when × hides it until
// something new happens to it.

import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/components/providers/language-provider";
import type { AttentionLine } from "@/hooks/use-notification-center";
import { needsLook, useNeedsWords } from "./needs-words";

export interface NotificationNeedsStripProps {
    lines: AttentionLine[];
    /** Show this many, then a "+N" button. Omit to show every line. */
    limit?: number;
    /** The "+N" button: show every line (the «يحتاجك» button). */
    onMore?: () => void;
    onHide: (line: AttentionLine) => void;
    /** A line's notification was acted on: it counts as read. */
    onRead: (id: string) => void;
    /** After a button took the reader somewhere (closes the bell or the drawer). */
    onNavigate?: () => void;
}

export function NotificationNeedsStrip({ lines, limit, onMore, onHide, onRead, onNavigate }: NotificationNeedsStripProps) {
    const { t } = useLanguage();
    const { textOf, actionOf } = useNeedsWords({ onRead, onNavigate });

    if (lines.length === 0) return null;
    const shown = limit === undefined ? lines : lines.slice(0, limit);
    const hidden = lines.length - shown.length;

    return (
        <section
            aria-label={t("notifications.kind.attention")}
            className="border-b border-[var(--card-border)] bg-amber-50/60 dark:bg-amber-500/5"
        >
            <ul className="divide-y divide-amber-200/60 dark:divide-amber-500/10">
                {shown.map((line) => {
                    const action = actionOf(line);
                    const { Icon, tone } = needsLook(line);
                    return (
                        <li key={line.key} data-needs-key={line.key} className="flex items-center gap-2.5 px-4 py-2">
                            <span
                                aria-hidden="true"
                                className={cn(
                                    "h-1.5 w-1.5 shrink-0 rounded-full",
                                    line.priority === "urgent" ? "bg-rose-500" : line.priority === "high" ? "bg-amber-500" : "bg-amber-300",
                                )}
                            />
                            <span className="shrink-0"><Icon className={cn("w-4 h-4", tone)} /></span>
                            <p dir="auto" className="min-w-0 flex-1 text-left text-[13px] font-medium leading-snug text-foreground line-clamp-2">
                                {textOf(line)}
                            </p>
                            {action && (
                                <button
                                    type="button"
                                    onClick={action.run}
                                    className="shrink-0 rounded-full border border-amber-300 bg-[var(--card-bg)] px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-amber-100 dark:border-amber-500/30 dark:hover:bg-amber-500/10 transition-colors"
                                >
                                    {action.label}
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => onHide(line)}
                                className="shrink-0 rounded-full p-1 text-muted-foreground hover:bg-amber-100 hover:text-foreground dark:hover:bg-amber-500/10 transition-colors"
                                title={t("notifications.needs.hide")}
                                aria-label={t("notifications.needs.hide")}
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        </li>
                    );
                })}
            </ul>
            {hidden > 0 && onMore && (
                <button
                    type="button"
                    onClick={onMore}
                    className="w-full px-4 py-1.5 text-left text-xs font-semibold text-amber-800 hover:bg-amber-100/70 dark:text-amber-300 dark:hover:bg-amber-500/10 transition-colors"
                >
                    {t("notifications.needs.more", { count: hidden })}
                </button>
            )}
        </section>
    );
}
