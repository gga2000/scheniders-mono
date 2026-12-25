"use client";

// =====================================================================
// PageTemplateEmptyState — Schneiders Builder v2
// =====================================================================
// Replaces the dry "No blocks yet. Click + Add block" empty state in the
// Inspector "Blocks" tab with the five curated page templates, on the same
// cards as the template window. The merchant can either:
//   - click a template card → confirm dialog → applyTemplate, or
//   - click "Or start blank ↓" → dismiss this view and reveal the
//     existing flat empty state (the host owns dismissal — we just
//     fire `onStartBlank`).
//
// This component renders inside `section-list-panel.tsx` only when
// `sections.length === 0` AND the merchant hasn't dismissed it.
// =====================================================================

import { useCallback, useMemo, useState, type ReactElement } from "react";
import { useModalFocus } from "@scheniders/ui/focus-return";
import { Check, LayoutTemplate, X } from "lucide-react";
import type { PageId, SectionInstance } from "@scheniders/shared";
import {
    PAGE_TEMPLATES,
    applyTemplate,
    templatesForPage,
    type PageTemplate,
} from "@/lib/page-templates";
import { STRINGS, sectionCount, t as tx, tFormat } from "@/lib/editor-i18n";
import { useResolvedEditorLocale } from "@/lib/editor-locale-context";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { useUpgradeStore } from "@/store/use-upgrade-store";
import { PlanLockedRow } from "@/components/plans/plan-gate";
import type { LocaleCode } from "@scheniders/shared";
import { TemplateSketch } from "./template-sketch";
import { sectionList, templateName } from "./template-words";

export interface PageTemplateEmptyStateProps {
    /** Current number of sections on the active page. Drives the defensive
     *  "this will replace N sections" warning — should be 0 in practice. */
    currentSectionCount: number;
    /** Called with rehashed template sections when the merchant confirms. */
    onApply: (sections: SectionInstance[]) => void;
    /** Called when the merchant clicks "Or start blank ↓" — host should
     *  dismiss this view to reveal the flat empty state / add button. */
    onStartBlank: () => void;
    /** Editor locale; falls through `useResolvedEditorLocale` defaults. */
    activeLocale?: LocaleCode;
    /**
     * Active page — templates that don't fully fit it are hidden and
     * applied sections are re-validated (BUG29). Omitted = all templates.
     */
    activePageId?: PageId;
    /** Test-only — override the template list. */
    templatesOverride?: PageTemplate[];
}

export function PageTemplateEmptyState(
    props: PageTemplateEmptyStateProps,
): ReactElement | null {
    const {
        currentSectionCount,
        onApply,
        onStartBlank,
        activeLocale,
        activePageId,
        templatesOverride,
    } = props;

    const locale = useResolvedEditorLocale(activeLocale);
    const templates =
        templatesOverride ??
        (activePageId ? templatesForPage(activePageId) : PAGE_TEMPLATES);
    const [pendingId, setPendingId] = useState<string | null>(null);
    // Page templates open on Team (store.design): the cards still show
    // what each template builds, and a pick opens the upgrade moment.
    const design = usePlanFeature("store.design").allowed;
    const showUpgrade = useUpgradeStore((s) => s.show);
    const pick = (id: string): void => {
        if (design) setPendingId(id);
        else showUpgrade("store.design");
    };

    const pending = useMemo<PageTemplate | null>(() => {
        if (!pendingId) return null;
        return templates.find((t) => t.id === pendingId) ?? null;
    }, [templates, pendingId]);

    const handleConfirm = useCallback((): void => {
        if (!pending) return;
        onApply(applyTemplate(pending, activePageId));
        setPendingId(null);
    }, [pending, onApply, activePageId]);

    // No template fits this page (checkout, cart…) — nothing to offer.
    if (templates.length === 0) return null;

    return (
        <div
            data-testid="page-template-empty-state"
            className="flex flex-col gap-3"
        >
            <header className="flex items-start gap-2 px-1">
                <LayoutTemplate
                    className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                    aria-hidden="true"
                />
                <div className="min-w-0">
                    <h3 className="text-sm font-semibold tracking-tight">
                        {tx(STRINGS.page_template.title, locale)}
                    </h3>
                    <p className="mt-0.5 text-xs text-foreground/80">
                        {tx(STRINGS.page_template.subtitle, locale)}
                    </p>
                </div>
            </header>

            {!design && <PlanLockedRow feature="store.design" />}
            <ul
                data-testid="page-template-empty-state-list"
                className="grid grid-cols-1 gap-2.5"
            >
                {templates.map((tpl) => (
                    <li key={tpl.id}>
                        <TemplateCard template={tpl} locale={locale} onPick={() => pick(tpl.id)} />
                    </li>
                ))}
            </ul>

            <button
                type="button"
                data-testid="page-template-empty-state-start-blank"
                onClick={onStartBlank}
                className="mt-1 inline-flex items-center justify-center self-center gap-1 rounded-md px-3 py-2 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground"
            >
                {tx(STRINGS.page_template.start_blank, locale)}
            </button>

            {pending ? (
                <ConfirmOverlay
                    template={pending}
                    currentSectionCount={currentSectionCount}
                    onCancel={() => setPendingId(null)}
                    onConfirm={handleConfirm}
                    locale={locale}
                />
            ) : null}
        </div>
    );
}

interface TemplateCardProps {
    template: PageTemplate;
    locale: LocaleCode;
    onPick: () => void;
}

function TemplateCard({ template, locale, onPick }: TemplateCardProps): ReactElement {
    return (
        <button
            type="button"
            data-testid={`page-template-empty-state-card-${template.id}`}
            onClick={onPick}
            className="sb-row flex w-full flex-col gap-2 rounded-xl border border-(--card-border) bg-(--card-bg) p-3 text-left shadow-(--card-shadow)"
        >
            <TemplateSketch types={template.sections.map((s) => s.type)} />
            <span className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-semibold">{templateName(template, locale)}</span>
                <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-muted/60 px-1.5 text-[10px] font-semibold tabular-nums text-muted-foreground">
                    {sectionCount(template.sections.length, locale)}
                </span>
            </span>
            <span className="line-clamp-2 text-xs text-foreground/80">{sectionList(template, locale)}</span>
        </button>
    );
}

interface ConfirmOverlayProps {
    template: PageTemplate;
    currentSectionCount: number;
    onCancel: () => void;
    onConfirm: () => void;
    locale: LocaleCode;
}

function ConfirmOverlay(p: ConfirmOverlayProps): ReactElement {
    const modalRef = useModalFocus<HTMLElement>(true, p.onCancel);
    return (
        <div
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="page-template-confirm-title"
            data-testid="page-template-empty-state-confirm"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
        >
            <button
                type="button"
                aria-hidden="true"
                tabIndex={-1}
                onClick={p.onCancel}
                data-testid="page-template-empty-state-confirm-backdrop"
                className="absolute inset-0 cursor-default"
            />
            <div
                className="relative z-10 flex w-full max-w-md flex-col gap-3 rounded-lg border border-(--card-border) bg-(--card-bg) p-4 shadow-xl"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-start justify-between gap-2">
                    <h4 id="page-template-confirm-title" className="text-sm font-semibold">
                        {tFormat(STRINGS.page_template.apply_title, p.locale, {
                            name: templateName(p.template, p.locale),
                        })}
                    </h4>
                    <button
                        type="button"
                        onClick={p.onCancel}
                        aria-label={tx(STRINGS.page_template.close, p.locale)}
                        data-testid="page-template-empty-state-confirm-close"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                    >
                        <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                </div>
                <p className="text-xs text-foreground/80">
                    {sectionList(p.template, p.locale)}
                </p>
                {p.currentSectionCount > 0 && (
                    <div
                        data-testid="page-template-empty-state-confirm-warning"
                        className="rounded-md border border-yellow-400/40 bg-yellow-50 px-3 py-2 text-xs text-yellow-900"
                    >
                        {p.currentSectionCount === 1
                            ? tx(STRINGS.page_template.warning_replace_one, p.locale)
                            : tFormat(
                                  STRINGS.page_template.warning_replace_many,
                                  p.locale,
                                  { n: p.currentSectionCount },
                              )}
                    </div>
                )}
                <p className="text-[11px] font-semibold uppercase tracking-wide text-foreground/70">
                    {p.template.sections.length === 1
                        ? tx(STRINGS.page_template.includes_count_one, p.locale)
                        : tFormat(STRINGS.page_template.includes_count_many, p.locale, {
                              n: p.template.sections.length,
                          })}
                </p>
                <div className="flex items-center justify-end gap-2">
                    <button
                        type="button"
                        data-testid="page-template-empty-state-confirm-cancel"
                        onClick={p.onCancel}
                        className="inline-flex h-8 items-center rounded-md px-3 text-xs font-semibold text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                    >
                        {tx(STRINGS.page_template.cancel, p.locale)}
                    </button>
                    <button
                        type="button"
                        data-testid="page-template-empty-state-confirm-apply"
                        onClick={p.onConfirm}
                        className="inline-flex h-8 items-center gap-1 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
                    >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        {tx(STRINGS.page_template.apply, p.locale)}
                    </button>
                </div>
            </div>
        </div>
    );
}
