"use client";

import { useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

interface EditorChapterProps {
    /** The jump bar scrolls here. */
    id?: string;
    title: string;
    /** One quiet line after the title: what this part is for. */
    hint?: string;
    /** A count after the title, like the number of note cards. */
    count?: number;
    /** Buttons at the far end of the heading row. */
    actions?: React.ReactNode;
    /** Put the content in one white card (default), or lay it on the page as it is. */
    card?: boolean;
    className?: string;
    children: React.ReactNode;
}

/**
 * One part of the product page under the first screen: a line across the
 * page, a real heading on the sand, and the fields in one white card. Every
 * part reads the same way, so the page reads as chapters, not a stack of boxes.
 */
export function EditorChapter({ id, title, hint, count, actions, card = true, className, children }: EditorChapterProps) {
    const textDir = useTextDir();
    const titleId = id ? `${id}-title` : undefined;
    return (
        <section id={id} aria-labelledby={titleId} className={cn("scroll-mt-36 border-t border-[var(--card-border)] pt-8", className)}>
            <div className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h2 id={titleId} className="text-xl font-semibold tracking-tight text-foreground">
                    <bdi dir={textDir}>{title}</bdi>
                    {count !== undefined && <span className="ms-2 text-base font-normal text-muted tabular-nums">{count}</span>}
                </h2>
                {hint && (
                    <p dir={textDir} className="text-left text-[13.5px] text-muted">
                        {hint}
                    </p>
                )}
                {actions && <div className="ms-auto flex items-center gap-2 self-center">{actions}</div>}
            </div>
            {card ? (
                <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-6">{children}</div>
            ) : (
                children
            )}
        </section>
    );
}
