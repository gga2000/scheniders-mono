"use client";

import Link from "next/link";
import { Plus, type LucideIcon } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

export interface PreviewRow {
    id: string;
    /** The chip's colours. */
    tone: string;
    icon: LucideIcon;
}

export interface PreviewGain {
    id: string;
    icon: LucideIcon;
}

/**
 * A page with nothing on it yet shows what it becomes, not an empty box
 * (Ali, 16 Dec: show the page as it looks when the shop is running).
 *
 * The rows are example text drawn on the page, never records: they are in
 * no query, count or export, so they cannot reach a merchant's numbers, and
 * the first real row replaces this whole block. Words come from
 * `<prefix>.stamp|title|body|cta|hint`, `<prefix>.row.<id>.who|what|status`
 * and `<prefix>.gain.<id>`.
 */
export function FirstRunPreview({
    prefix,
    rows,
    gains,
    action,
    testId,
}: {
    prefix: string;
    rows: readonly PreviewRow[];
    gains: readonly PreviewGain[];
    /** The one next step: a click on this page, or a link to another. Left out for a member who may not take it. */
    action?: { onClick: () => void } | { href: string };
    testId: string;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const cta = "inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[var(--nav-accent)] px-4 text-sm font-bold text-neutral-900 hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";

    return (
        <div className="grid gap-4 px-2 py-6 text-left lg:grid-cols-[minmax(0,1fr)_340px]" data-testid={testId}>
            <div className="grid content-start gap-2" aria-hidden="true">
                <span dir={dir} className="justify-self-start rounded-lg border border-dashed border-neutral-400 px-2 py-0.5 text-[11px] font-bold text-muted-foreground">
                    {t(`${prefix}.stamp`)}
                </span>
                {rows.map((row) => {
                    const Icon = row.icon;
                    return (
                        <div key={row.id} className="flex select-none items-center gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3 opacity-80">
                            <span className="h-9 w-9 shrink-0 rounded-full bg-[var(--background)]" />
                            <span className="grid min-w-0 flex-1 gap-0.5">
                                <span dir={dir} className="truncate text-left text-sm font-bold text-foreground">{t(`${prefix}.row.${row.id}.who`)}</span>
                                <span dir={dir} className="truncate text-left text-xs text-muted-foreground">{t(`${prefix}.row.${row.id}.what`)}</span>
                            </span>
                            <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold", row.tone)}>
                                <Icon className="h-3.5 w-3.5" />
                                <span dir={dir}>{t(`${prefix}.row.${row.id}.status`)}</span>
                            </span>
                        </div>
                    );
                })}
            </div>

            <div className="grid content-start gap-3 rounded-2xl bg-neutral-900 p-4 text-white">
                <h3 dir={dir} className="text-left text-base font-bold">{t(`${prefix}.title`)}</h3>
                <p dir={dir} className="text-left text-[13px] text-neutral-300">{t(`${prefix}.body`)}</p>
                <ul className="grid gap-1.5">
                    {gains.map((gain) => {
                        const Icon = gain.icon;
                        return (
                            <li key={gain.id} className="flex items-center gap-2 rounded-lg bg-white/10 px-2.5 py-2 text-[13px] font-semibold">
                                <Icon className="h-4 w-4 shrink-0 text-[var(--nav-accent)]" aria-hidden="true" />
                                <span dir={dir} className="flex-1 text-left">{t(`${prefix}.gain.${gain.id}`)}</span>
                            </li>
                        );
                    })}
                </ul>
                {action && "href" in action && (
                    <Link href={action.href} data-testid={`${testId}-action`} className={cta}>
                        <span dir={dir}>{t(`${prefix}.cta`)}</span>
                    </Link>
                )}
                {action && "onClick" in action && (
                    <button type="button" onClick={action.onClick} data-testid={`${testId}-action`} className={cta}>
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        <span dir={dir}>{t(`${prefix}.cta`)}</span>
                    </button>
                )}
                <p dir={dir} className="text-left text-xs text-neutral-400">{t(`${prefix}.hint`)}</p>
            </div>
        </div>
    );
}
