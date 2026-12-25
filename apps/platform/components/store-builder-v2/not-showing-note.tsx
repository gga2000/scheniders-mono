"use client";

// Above a section's settings: why the section isn't in the store right now
// and what brings it back. Amber when the merchant has something to do, quiet
// when the section is only waiting for its product or its moment.

import { ArrowUpRight, EyeOff } from "lucide-react";
import type { LocaleCode } from "@scheniders/shared";
import { STRINGS, t, tFormat } from "@/lib/editor-i18n";
import { needsMerchant, unfinishedLabels, type NotShowing } from "@/lib/section-showing";
import { cn } from "@/lib/utils";

const PLACES = {
    products: { href: "/products", label: STRINGS.section_edit.not_showing_open_products },
    categories: { href: "/products?tab=categories", label: STRINGS.section_edit.not_showing_open_categories },
} as const;

function reason(state: NotShowing, sectionType: string, locale: LocaleCode): string {
    if (state.why === "unfinished") {
        const fields = unfinishedLabels(sectionType, state.fields, locale);
        return tFormat(STRINGS.section_edit.not_showing_unfinished, locale, { fields });
    }
    if (!state.needs) return t(STRINGS.section_edit.not_showing_nothing, locale);
    return locale === "ar" ? state.needs.ar : state.needs.en;
}

export function NotShowingNote({ state, sectionType, locale }: { state: NotShowing; sectionType: string; locale: LocaleCode }) {
    const todo = needsMerchant(state);
    const title = todo ? "not_showing_title" : state.why === "empty" && state.waitsFor === "moment" ? "not_showing_moment" : "not_showing_product";
    const place = state.why === "empty" && state.needs?.at ? PLACES[state.needs.at] : null;
    return (
        <div
            role="status"
            data-testid="section-not-showing-note"
            data-todo={todo}
            className={cn(
                "mb-3 flex items-start gap-2 rounded-xl border p-3 text-xs leading-relaxed",
                todo
                    ? "border-amber-300/60 bg-amber-50 text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200"
                    : "border-(--card-border) bg-muted/40 text-muted-foreground",
            )}
        >
            <EyeOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1 space-y-1">
                <p className={cn("font-semibold", !todo && "text-foreground")}>{t(STRINGS.section_edit[title], locale)}</p>
                <p>{reason(state, sectionType, locale)}</p>
                {place ? (
                    <a
                        href={place.href}
                        target="_blank"
                        rel="noopener"
                        data-testid="section-not-showing-open"
                        className="inline-flex items-center gap-1 pt-0.5 font-semibold underline underline-offset-2 hover:no-underline"
                    >
                        {t(place.label, locale)}
                        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                    </a>
                ) : null}
            </div>
        </div>
    );
}
