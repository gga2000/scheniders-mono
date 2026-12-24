"use client";

// =====================================================================
// PublishConfirmSheet — Builder v2
// =====================================================================
// Side sheet opened when the merchant clicks Publish. Surfaces:
//   1. Changes since the last publish (diff section — top)
//   2. Blocking health warnings (below)
//   3. "Publish anyway" outline button (footer)
//
// Health no longer blocks publish — the merchant stays in control.
// =====================================================================

import { useEffect, useMemo, useState } from "react";
import { useModalFocus } from "@scheniders/ui/focus-return";
import {
    AlertTriangle,
    ChevronDown,
    ChevronRight,
    Minus,
    Pencil,
    Plus,
    Rocket,
    RotateCw,
    Sparkles,
    X,
} from "lucide-react";
import type {
    HealthCheck,
    CheckResult,
    PageId,
    StoreConfigV2,
} from "@scheniders/shared";
import { cn } from "@/lib/utils";
import { STRINGS, t, tFormat } from "@/lib/editor-i18n";
import { useEditorLocale } from "@/lib/editor-locale-context";
import { useEditorMode } from "@/lib/editor-mode-context";
import {
    computePublishDiff,
    summarisePageChangeCounts,
    type FieldDelta,
    type PageDiff,
    type PublishDiff,
    type SectionChange,
    type SettingsArea,
} from "@/lib/publish-diff";
import { resolveFieldLabel } from "@/lib/section-field-meta";
import type { EditorString } from "@/lib/editor-i18n";
import { getManifestEntry, sectionDisplayName } from "@/lib/sections-manifest";
import type { LocaleCode } from "@scheniders/shared";
import { getPageLabel } from "./page-tree";
import { checkCopyFixLabel, checkCopyMessage } from "@/lib/health-check-copy";

/* ─────────────────────────────────────────────────────────────────── */
/* Localized copy for the checks this sheet surfaces                    */
/* ─────────────────────────────────────────────────────────────────── */
// Localized check copy is shared with the Health screen (UX2-02) —
// single source in lib/health-check-copy.ts.
function checkMessage(check: HealthCheck & CheckResult, locale: LocaleCode): string {
    return checkCopyMessage(check.id, check.message ?? check.id, locale, check.status, check.reason);
}

function checkFixLabel(check: HealthCheck & CheckResult, locale: LocaleCode): string | null {
    if (!check.fix_action) return null;
    return checkCopyFixLabel(check.id, check.fix_action.label, locale, check.status, check.reason) ?? null;
}

const CATEGORY_LABELS: Record<string, EditorString> = {
    ad_compliance: STRINGS.health.cat_ad_compliance,
    conversion: STRINGS.health.cat_conversion,
    seo: STRINGS.health.cat_seo,
    trust: STRINGS.health.cat_trust,
    content: STRINGS.health.cat_content,
    performance: STRINGS.health.cat_performance,
};

function categoryLabel(category: string, locale: LocaleCode): string {
    const s = CATEGORY_LABELS[category];
    return s ? t(s, locale) : category.replace(/_/g, " ");
}

export interface PublishConfirmSheetProps {
    open: boolean;
    /** Every Store Health check that is not passing (none of them block). */
    openChecks: Array<HealthCheck & CheckResult>;
    onClose: () => void;
    onPublishAnyway: () => void;
    onJumpToFix: (fix: NonNullable<CheckResult["fix_action"]>) => void;
    busy?: boolean;
    /** Why the last publish attempt failed. "failed": the sheet stays open and
     *  the action button becomes a Retry. "conflict": someone else published
     *  first, so a retry cannot work; the action becomes Reload. */
    error?: "failed" | "conflict" | "locked" | null;
    /** Required for the diff section. */
    config?: StoreConfigV2;
    /**
     * Last-published config, used to compute the diff. `null` (or omitted)
     * triggers the "First publish — everything is new." copy.
     */
    publishedConfig?: StoreConfigV2 | null;
}

export function PublishConfirmSheet({
    open,
    openChecks,
    onClose,
    onPublishAnyway,
    onJumpToFix,
    busy,
    error,
    config,
    publishedConfig,
}: PublishConfirmSheetProps): React.ReactElement | null {
    const modalRef = useModalFocus<HTMLElement>(open);
    const locale = useEditorLocale();
    const { mode } = useEditorMode();
    // S3-05 (Simple): advisory recommendations sit behind a quiet toggle so
    // ad-tech checks don't stand between a first-timer and «انشر متجري».
    // Advanced keeps them expanded.
    const [recsOpen, setRecsOpen] = useState<boolean>(false);
    // A failing check is a problem shoppers will see, not advice: never
    // fold it away, and say so in the subtitle.
    const problemCount = openChecks.filter((c) => c.status === "fail").length;
    const collapseRecs = mode === "simple" && openChecks.length > 0 && problemCount === 0;
    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent): void => {
            if (e.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [open, onClose]);

    const diff = useMemo<PublishDiff | null>(() => {
        if (!config) return null;
        return computePublishDiff(publishedConfig ?? null, config);
    }, [config, publishedConfig]);

    if (!open) return null;

    return (
        <div
            data-testid="publish-confirm-sheet"
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-label={t(STRINGS.publish.confirm_title, locale)}
            className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-sm"
            onClick={onClose}
        >
            <div
                className="relative flex h-full w-full max-w-md flex-col overflow-hidden rounded-l-2xl border-l border-(--card-border) bg-(--card-bg) shadow-[0_30px_80px_-20px_rgba(0,0,0,0.5)]"
                onClick={(e) => e.stopPropagation()}
            >
                <header className="flex shrink-0 items-start justify-between gap-3 border-b border-(--card-border) px-5 py-4">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                        <span
                            aria-hidden="true"
                            className="sb-tile sb-tile--conversion flex h-9 w-9 shrink-0"
                        >
                            <Rocket className="h-5 w-5" />
                        </span>
                        <div className="min-w-0 [&_*]:text-left!">
                            <h2 className="text-base font-bold text-foreground">
                                {t(STRINGS.publish.confirm_title, locale)}
                            </h2>
                            <p className="text-left! mt-0.5 text-xs text-muted-foreground">
                                {openChecks.length === 0
                                    ? t(STRINGS.publish.confirm_all_clear, locale)
                                    : problemCount > 0
                                      ? tFormat(
                                            problemCount === 1
                                                ? STRINGS.publish.confirm_problems_one
                                                : STRINGS.publish.confirm_problems_many,
                                            locale,
                                            { n: problemCount },
                                        )
                                      : tFormat(
                                          openChecks.length === 1
                                              ? STRINGS.publish.confirm_subtitle_one
                                              : STRINGS.publish.confirm_subtitle_many,
                                          locale,
                                          { n: openChecks.length },
                                      )}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label={t(STRINGS.common.close, locale)}
                        data-testid="publish-confirm-sheet-close"
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-foreground/70 transition-colors hover:bg-black/5 hover:text-foreground"
                    >
                        <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                </header>

                <div className="flex-1 overflow-y-auto p-3">
                    {/* ── Changes-since-last-publish diff ───────────────── */}
                    {diff ? (
                        <PublishDiffSection diff={diff} locale={locale} />
                    ) : null}

                    {/* ── Health warnings ───────────────────────────────── */}
                    <section
                        data-testid="publish-confirm-sheet-list"
                        className={cn(
                            "mt-3",
                            diff && diff.pages.length > 0 && "border-t border-(--card-border) pt-3",
                        )}
                    >
                        {openChecks.length === 0 ? null : collapseRecs && !recsOpen ? (
                            <button
                                type="button"
                                data-testid="publish-confirm-sheet-recs-toggle"
                                onClick={() => setRecsOpen(true)}
                                aria-expanded={false}
                                className="flex w-full items-center justify-between gap-2 rounded-xl border border-(--card-border) bg-background px-3 py-2.5 text-sm text-foreground/80 transition-colors hover:bg-muted/40"
                            >
                                <span className="inline-flex items-center gap-2">
                                    <AlertTriangle
                                        className={cn(
                                            "h-4 w-4",
                                            openChecks.some((c) => c.status === "fail") ? "text-red-600 dark:text-red-400" : "text-amber-500",
                                        )}
                                        aria-hidden="true"
                                    />
                                    {tFormat(STRINGS.publish.recommendations_toggle, locale, {
                                        n: openChecks.length,
                                    })}
                                </span>
                                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                            </button>
                        ) : (
                            <>
                                <h3 className="text-left! mb-2 text-[11px] font-semibold uppercase tracking-wide text-foreground/80">
                                    {t(STRINGS.publish.checks_heading, locale)}
                                </h3>
                                <ul className="flex flex-col gap-2">
                                    {openChecks.map((check) => (
                                        <li
                                            key={check.id}
                                            data-testid={`publish-confirm-sheet-item-${check.id}`}
                                            className="flex flex-col gap-2 rounded-xl border border-(--card-border) bg-background p-3"
                                        >
                                            <div className="flex items-start gap-2">
                                                <AlertTriangle
                                                    className={cn(
                                                        "mt-0.5 h-4 w-4 shrink-0",
                                                        check.status === "fail" ? "text-red-600 dark:text-red-400" : "text-amber-500",
                                                    )}
                                                    aria-hidden="true"
                                                />
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-start gap-1.5">
                                                        <span className="min-w-0 flex-1 text-sm font-semibold text-foreground/90">
                                                            {checkMessage(check, locale)}
                                                        </span>
                                                        <span
                                                            className={cn(
                                                                "inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-1.5 py-0.5 text-[10px] font-semibold uppercase",
                                                                check.status === "fail"
                                                                    ? "bg-red-500/15 text-red-800 dark:text-red-300"
                                                                    : "bg-amber-500/15 text-amber-800 dark:text-amber-300",
                                                            )}
                                                        >
                                                            {/* Publishing is never actually gated on these —
                                                                the chip must read as advice, not prohibition.
                                                                A fault still says it is one. */}
                                                            {t(check.status === "fail" ? STRINGS.publish.fail_chip : STRINGS.publish.warn_chip, locale)}
                                                        </span>
                                                    </div>
                                                    <span className="text-[11px] uppercase tracking-wide text-muted-foreground">
                                                        {categoryLabel(check.category, locale)}
                                                        {/* Same page line as the Health screen, so the
                                                            merchant knows which page to open. */}
                                                        {check.fix_action?.go_to?.kind === "section" ? (
                                                            <span data-testid={`publish-confirm-sheet-item-${check.id}-page`}>
                                                                {" · "}
                                                                {tFormat(STRINGS.health.on_page, locale, {
                                                                    page: getPageLabel(check.fix_action.go_to.page_id, locale),
                                                                })}
                                                            </span>
                                                        ) : null}
                                                    </span>
                                                </div>
                                            </div>
                                            {check.fix_action ? (
                                                <button
                                                    type="button"
                                                    data-testid={`publish-confirm-sheet-fix-${check.id}`}
                                                    onClick={() => onJumpToFix(check.fix_action!)}
                                                    className="self-start inline-flex h-7 items-center rounded-md border border-(--card-border) bg-(--card-bg) px-2.5 text-xs font-semibold text-foreground/80 hover:text-foreground"
                                                >
                                                    {checkFixLabel(check, locale)}
                                                </button>
                                            ) : null}
                                        </li>
                                    ))}
                                </ul>
                            </>
                        )}
                    </section>
                </div>

                <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-(--card-border) px-4 py-3">
                    {error && !busy ? (
                        <span
                            data-testid="publish-confirm-sheet-error"
                            role="alert"
                            className="mr-auto text-sm font-medium text-rose-600 dark:text-rose-400"
                        >
                            {t(
                                error === "conflict"
                                    ? STRINGS.publish.conflict_message
                                    : error === "locked"
                                      ? STRINGS.publish.locked_message
                                      : STRINGS.publish.failed,
                                locale,
                            )}
                        </span>
                    ) : null}
                    <button
                        type="button"
                        onClick={onClose}
                        data-testid="publish-confirm-sheet-cancel"
                        className="inline-flex h-9 items-center rounded-lg border border-(--card-border) bg-(--card-bg) px-3.5 text-sm font-medium text-foreground/80 transition-colors hover:bg-black/5 hover:text-foreground"
                    >
                        {t(STRINGS.publish.cancel, locale)}
                    </button>
                    {error === "conflict" && !busy ? (
                        <button
                            type="button"
                            onClick={() => window.location.reload()}
                            data-testid="publish-confirm-sheet-reload"
                            className="sb-publish inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-sm font-semibold text-primary-foreground"
                        >
                            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                            {t(STRINGS.publish.conflict_reload, locale)}
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={onPublishAnyway}
                            disabled={busy}
                            data-testid="publish-confirm-sheet-publish-anyway"
                            className="sb-publish inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                        >
                            <Rocket className="h-3.5 w-3.5" aria-hidden="true" />
                            {busy
                                ? t(STRINGS.publish.publishing, locale)
                                : error
                                  ? t(STRINGS.publish.retry, locale)
                                  : t(STRINGS.publish.publish_cta, locale)}
                        </button>
                    )}
                </footer>
            </div>
        </div>
    );
}

/* ─────────────────────────────────────────────────────────────────── */
/* Diff renderer                                                        */
/* ─────────────────────────────────────────────────────────────────── */

function PublishDiffSection({
    diff,
    locale,
}: {
    diff: PublishDiff;
    locale: LocaleCode;
}): React.ReactElement {
    if (diff.isFirstPublish) {
        return (
            <section
                data-testid="publish-diff"
                data-first-publish="true"
                className="rounded-xl border border-(--card-border) bg-background p-3"
            >
                <h3 className="text-left! mb-1 flex items-center gap-1.5 text-sm font-semibold text-foreground">
                    <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
                    {t(STRINGS.publish.diff_heading, locale)}
                </h3>
                <p
                    data-testid="publish-diff-first-publish"
                    className="text-xs text-foreground/80"
                >
                    {t(STRINGS.publish.diff_first_publish, locale)}
                </p>
            </section>
        );
    }

    if (
        diff.totalChanges === 0 &&
        !diff.brandKitChanged &&
        diff.globalsChanged.length === 0 &&
        diff.settingsChanged.length === 0
    ) {
        return (
            <section
                data-testid="publish-diff"
                data-empty="true"
                className="rounded-xl border border-dashed border-(--card-border) p-3"
            >
                <h3 className="text-left! mb-1 text-sm font-semibold text-foreground">
                    {t(STRINGS.publish.diff_heading, locale)}
                </h3>
                <p className="text-left! text-xs text-muted-foreground">
                    {t(STRINGS.publish.diff_no_changes, locale)}
                </p>
            </section>
        );
    }

    return (
        <section
            data-testid="publish-diff"
            className="rounded-xl border border-(--card-border) bg-background"
        >
            <header className="border-b border-(--card-border) px-3 py-2">
                <h3 className="text-left! text-sm font-semibold text-foreground">
                    {t(STRINGS.publish.diff_heading, locale)}
                </h3>
            </header>
            <div className="flex flex-col">
                {diff.brandKitChanged && (
                    <div
                        data-testid="publish-diff-brand-kit"
                        className="flex items-center gap-2 border-b border-(--card-border) px-3 py-2 text-xs"
                    >
                        <Pencil className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                        <span className="font-semibold text-foreground">
                            {t(STRINGS.publish.diff_brand_kit, locale)}
                        </span>
                        <span className="text-muted-foreground">
                            {t(STRINGS.publish.diff_brand_kit_desc, locale)}
                        </span>
                    </div>
                )}
                {diff.globalsChanged.length > 0 && (
                    <div
                        data-testid="publish-diff-globals"
                        className="flex flex-wrap items-center gap-1.5 border-b border-(--card-border) px-3 py-2 text-xs"
                    >
                        <Pencil className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                        <span className="font-semibold text-foreground">
                            {t(STRINGS.publish.diff_globals, locale)}
                        </span>
                        {diff.globalsChanged.map((slot) => (
                            <span
                                key={slot}
                                className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300"
                            >
                                {t(STRINGS.publish[`global_${slot}`], locale)}
                            </span>
                        ))}
                    </div>
                )}
                {diff.settingsChanged.length > 0 && (
                    <div
                        data-testid="publish-diff-settings"
                        className="flex flex-wrap items-center gap-1.5 border-b border-(--card-border) px-3 py-2 text-xs"
                    >
                        <Pencil className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                        <span className="font-semibold text-foreground">
                            {t(STRINGS.publish.diff_settings, locale)}
                        </span>
                        {diff.settingsChanged.map((area) => (
                            <span
                                key={area}
                                data-testid={`publish-diff-settings-${area}`}
                                className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300"
                            >
                                {t(settingsAreaLabel(area), locale)}
                            </span>
                        ))}
                    </div>
                )}
                <ul className="flex flex-col">
                    {diff.pages.map((page) => (
                        <PageGroup key={page.page_id} page={page} locale={locale} />
                    ))}
                </ul>
            </div>
        </section>
    );
}

function PageGroup({
    page,
    locale,
}: {
    page: PageDiff;
    locale: LocaleCode;
}): React.ReactElement {
    const [open, setOpen] = useState<boolean>(true);
    const counts = summarisePageChangeCounts(page);
    return (
        <li className="border-b border-(--card-border) last:border-b-0">
            <button
                type="button"
                data-testid={`publish-diff-page-${page.page_id}`}
                onClick={() => setOpen((v) => !v)}
                aria-expanded={open}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs hover:bg-muted/40"
            >
                {open ? (
                    <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                ) : (
                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                )}
                <span className="font-semibold text-foreground">{getPageLabel(page.page_id, locale)}</span>
                <span className="ml-auto flex items-center gap-1">
                    {counts.added > 0 && (
                        <span
                            data-testid={`publish-diff-page-${page.page_id}-added-count`}
                            className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300"
                        >
                            <Plus className="h-3 w-3" aria-hidden="true" />
                            {/* Same worded chips as version history; one count, not two. */}
                            {tFormat(STRINGS.advanced_chrome.vh_chip_added, locale, { n: counts.added })}
                        </span>
                    )}
                    {counts.removed > 0 && (
                        <span
                            data-testid={`publish-diff-page-${page.page_id}-removed-count`}
                            className="inline-flex items-center gap-0.5 rounded-full bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-800 dark:text-rose-300"
                        >
                            <Minus className="h-3 w-3" aria-hidden="true" />
                            {tFormat(STRINGS.advanced_chrome.vh_chip_removed, locale, { n: counts.removed })}
                        </span>
                    )}
                    {counts.modified > 0 && (
                        <span
                            data-testid={`publish-diff-page-${page.page_id}-modified-count`}
                            className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300"
                        >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                            {tFormat(STRINGS.advanced_chrome.vh_chip_changed, locale, { n: counts.modified })}
                        </span>
                    )}
                </span>
            </button>
            {open && (
                <ul className="flex flex-col gap-1 pb-2 pl-7 pr-3">
                    {page.changes.map((change) => (
                        <SectionChangeRow
                            key={change.section_id}
                            change={change}
                            pageId={page.page_id}
                            locale={locale}
                        />
                    ))}
                </ul>
            )}
        </li>
    );
}

function SectionChangeRow({
    change,
    pageId,
    locale,
}: {
    change: SectionChange;
    pageId: string;
    locale: LocaleCode;
}): React.ReactElement {
    const [open, setOpen] = useState<boolean>(false);
    const deltas = change.kind === "modified" ? (change.deltas ?? []) : [];
    const hasDeltas = deltas.length > 0;

    // S3-05: merchants see the section's display name, never the dev type.
    // A custom instance label (rename) wins; otherwise the localized manifest
    // name; the raw type only if the manifest doesn't know the section.
    const manifest = getManifestEntry(change.section_type);
    const displayName =
        change.label && change.label !== change.section_type
            ? change.label
            : manifest
              ? sectionDisplayName(manifest, locale)
              : change.section_type;

    const Icon =
        change.kind === "added"
            ? Plus
            : change.kind === "removed"
              ? Minus
              : Pencil;
    const iconClass =
        change.kind === "added"
            ? "text-emerald-600 dark:text-emerald-400"
            : change.kind === "removed"
              ? "text-rose-600 dark:text-rose-400"
              : "text-amber-600 dark:text-amber-400";

    return (
        <li
            data-testid={`publish-diff-section-${pageId}-${change.section_id}`}
            className="text-xs"
        >
            <button
                type="button"
                onClick={() => hasDeltas && setOpen((v) => !v)}
                disabled={!hasDeltas}
                aria-expanded={hasDeltas ? open : undefined}
                data-testid={`publish-diff-section-toggle-${change.section_id}`}
                className={cn(
                    "flex w-full items-center gap-1.5 rounded px-1 py-0.5 text-left",
                    hasDeltas && "hover:bg-muted/40 cursor-pointer",
                )}
            >
                <Icon className={cn("h-3 w-3 shrink-0", iconClass)} aria-hidden="true" />
                <span className="font-semibold text-foreground">{displayName}</span>
                {hasDeltas && (
                    <span className="ml-auto text-[10px] text-muted-foreground">
                        {open
                            ? t(STRINGS.publish.diff_hide, locale)
                            : deltas.length === 1
                              ? t(STRINGS.publish.diff_fields_one, locale)
                              : tFormat(STRINGS.publish.diff_fields_many, locale, {
                                    n: deltas.length,
                                })}
                    </span>
                )}
            </button>
            {hasDeltas && open && (
                <ul
                    data-testid={`publish-diff-section-deltas-${change.section_id}`}
                    className="ml-4 mt-1 flex flex-col gap-0.5 border-l border-(--card-border) pl-2"
                >
                    {deltas.map((delta, i) => (
                        <li key={i} className="text-[11px]">
                            <FieldDeltaRow delta={delta} sectionType={change.section_type} />
                        </li>
                    ))}
                </ul>
            )}
        </li>
    );
}

function FieldDeltaRow({
    delta,
    sectionType,
}: {
    delta: FieldDelta;
    sectionType: string;
}): React.ReactElement {
    const locale = useEditorLocale();
    const field = resolveFieldLabel(sectionType, delta.field, locale);
    const label =
        delta.kind === "i18n" && delta.locale
            ? `${field} (${t(STRINGS.languages[delta.locale], locale)})`
            : field;

    return (
        <div className="flex flex-col gap-0.5">
            <span className="font-semibold text-foreground/80">{label}</span>
            {delta.kind === "complex" ? (
                <span className="text-muted-foreground">{t(STRINGS.version_history.changed_past, locale)}</span>
            ) : (
                <span className="font-mono text-[10px] text-muted-foreground">
                    <span className="line-through text-rose-700/80 dark:text-rose-300/80">{stringifyPreview(delta.before)}</span>
                    <span className="mx-1">→</span>
                    <span className="text-emerald-700/90 dark:text-emerald-300/90">{stringifyPreview(delta.after)}</span>
                </span>
            )}
        </div>
    );
}

function stringifyPreview(v: unknown): string {
    if (v === undefined) return "(unset)";
    if (v === null) return "null";
    if (typeof v === "string") {
        return v.length > 60 ? `"${v.slice(0, 57)}…"` : `"${v}"`;
    }
    if (typeof v === "number" || typeof v === "boolean") return String(v);
    try {
        const s = JSON.stringify(v);
        return s.length > 60 ? `${s.slice(0, 57)}…` : s;
    } catch {
        return "(complex)";
    }
}

export type { PageId };

function settingsAreaLabel(area: SettingsArea): EditorString {
    switch (area) {
        case "segments":
            return STRINGS.page_tree.setting_segments;
        case "experiments":
            return STRINGS.page_tree.setting_experiments;
        case "schedules":
            return STRINGS.page_tree.setting_scheduled;
        case "languages":
            return STRINGS.version_history.group_languages;
        case "commerce":
            return STRINGS.version_history.group_commerce;
        case "redirects":
            return STRINGS.page_tree.setting_redirects;
        case "custom_pages":
            return STRINGS.page_tree.setting_custom_pages;
        case "custom_css":
            return STRINGS.publish.diff_custom_css;
    }
}
