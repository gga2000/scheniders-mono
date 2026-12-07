"use client";

import Link from "next/link";
import { ArrowUpRight, Gift } from "lucide-react";
import { STRINGS, t } from "@/lib/editor-i18n";
import { useEditorLocale } from "@/lib/editor-locale-context";

/** The bundles and free-gift screens stay where they are; offers that sit
 *  in the order form and after the order live on the Offers page. */
export function OffersPageLink() {
    const locale = useEditorLocale();
    return (
        <div
            data-testid="offers-page-link"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-(--card-border) bg-(--card-bg) px-3 py-2"
        >
            <span className="flex items-center gap-2 text-left! text-sm text-foreground" dir="auto">
                <Gift className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                {t(STRINGS.offers_link.title, locale)}
            </span>
            <Link href="/offers" className="inline-flex items-center gap-1 text-sm font-semibold text-foreground underline underline-offset-4">
                {t(STRINGS.offers_link.open, locale)}
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
        </div>
    );
}
