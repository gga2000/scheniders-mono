"use client";

import "./first-run.css";
import type { ReactNode } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";

/**
 * A page with nothing on it yet shows itself working, not an empty box and
 * not a paragraph (Ali, 16 Dec: "show them instead"). The scene is a moving
 * picture of the page with example data, stamped as an example; the only
 * words are one line and one button in the dock at the bottom.
 *
 * The scene is drawn, never data: it is in no query, count or export, and
 * the first real row replaces this whole block. Words come from
 * `<prefix>.stamp|line|cta`.
 */
export function LiveExample({
    prefix,
    testId,
    action,
    children,
}: {
    prefix: string;
    testId: string;
    /** The one next step: a click on this page, or a link to another. Left out for a member who may not take it. */
    action?: { kind: "click"; onClick: () => void } | { kind: "link"; href: string };
    children: ReactNode;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const cta = "fr-pulse inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[var(--nav-accent)] px-5 text-sm font-extrabold text-neutral-900 hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";

    return (
        <div className="relative px-2 pb-24 pt-4" data-testid={testId}>
            <span dir={dir} className="mb-3 inline-block rounded-full border border-dashed border-neutral-400 px-3 py-0.5 text-xs font-bold text-muted-foreground">
                {t(`${prefix}.stamp`)}
            </span>
            {children}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[var(--background)] to-transparent" />
            <div className="absolute inset-x-0 bottom-5 flex justify-center">
                <div className="fr-rise flex items-center gap-4 rounded-[20px] bg-neutral-900/95 py-2.5 pl-2.5 pr-5 text-white shadow-[0_24px_50px_-16px_rgba(0,0,0,0.6)] backdrop-blur">
                    {action?.kind === "link" && (
                        <Link href={action.href} data-testid={`${testId}-action`} className={cta}>
                            <span dir={dir}>{t(`${prefix}.cta`)}</span>
                        </Link>
                    )}
                    {action?.kind === "click" && (
                        <button type="button" onClick={action.onClick} data-testid={`${testId}-action`} className={cta}>
                            <Plus className="h-4 w-4" aria-hidden="true" />
                            <span dir={dir}>{t(`${prefix}.cta`)}</span>
                        </button>
                    )}
                    <span dir={dir} className={action ? "text-sm font-semibold" : "pl-2.5 text-sm font-semibold"}>{t(`${prefix}.line`)}</span>
                </div>
            </div>
        </div>
    );
}
