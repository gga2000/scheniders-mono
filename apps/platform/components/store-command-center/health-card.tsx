"use client";

import Link from "next/link";
import { HeartPulse, AlertTriangle, CheckCircle2, ArrowRight, Rocket } from "lucide-react";
import { emptyStoreConfigV2 } from "@scheniders/shared";
import { runHealthChecks, blockingChecks, healthBand, type HealthBand } from "@scheniders/shared/health-rules";
import type { LocaleCode, StoreConfigV2, FixAction, HealthContext } from "@scheniders/shared";
import { STRINGS, t, tFormat, type EditorString } from "@/lib/editor-i18n";
import { checkCopyFixLabel, checkCopyMessage } from "@/lib/health-check-copy";
import { getPageLabel } from "@/components/store-builder-v2/page-tree";

interface HealthCardProps {
    config: StoreConfigV2 | null;
    /** Contact numbers the storefront resolves outside the config. */
    healthContext?: HealthContext;
    /** A brand-new store (not published, nothing built) has no meaningful health
     * to score — show a neutral onboarding prompt instead of a red "failing" label. */
    isBrandNew?: boolean;
    /** Hub chrome locale — the store's `default_locale` (UX2-14). */
    locale: LocaleCode;
}

/**
 * Turn a health check's fix target into an editor deep-link so "Fix" lands the
 * merchant on the exact screen/page/section instead of the editor default.
 * (BUG36 — the rules engine already computes `fix_action.go_to`.)
 */
function fixHref(fix: FixAction | undefined): string {
    const go = fix?.go_to;
    if (!go) return "/store/edit";
    switch (go.kind) {
        case "settings":
            // "health" is an inline inspector tab, not a full screen.
            return go.key === "health"
                ? "/store/edit?tab=health"
                : `/store/edit?screen=${go.key}`;
        case "page":
            return go.tab
                ? `/store/edit?page=${go.page_id}&tab=${go.tab}`
                : go.open
                  ? `/store/edit?page=${go.page_id}&open=${go.open}`
                  : `/store/edit?page=${go.page_id}`;
        case "section":
            return go.field
                ? `/store/edit?page=${go.page_id}&section=${go.section_id}&field=${go.field}`
                : `/store/edit?page=${go.page_id}&section=${go.section_id}`;
        case "external":
            return go.href;
        default:
            return "/store/edit";
    }
}

const BAND_COLOR: Record<HealthBand, string> = {
    needs_work: "#ef4444",
    almost: "#f59e0b",
    ready: "#22d3a5",
    great: "#16a34a",
};

// The same words the editor's health screen uses for the same band.
const BAND_LABEL: Record<HealthBand, EditorString> = {
    needs_work: STRINGS.health.score_needs_work,
    almost: STRINGS.health.score_almost,
    ready: STRINGS.health.score_ready,
    great: STRINGS.health.score_great,
};

/** Simple SVG ring showing the score 0–100. */
function ScoreRing({ score, color }: { score: number; color: string }) {
    const r = 32;
    const circ = 2 * Math.PI * r;
    const filled = (score / 100) * circ;

    return (
        <svg width="80" height="80" viewBox="0 0 80 80" className="shrink-0">
            <circle
                cx="40" cy="40" r={r} fill="none"
                stroke="currentColor" strokeWidth="8"
                className="text-muted-foreground/30"
            />
            <circle
                cx="40" cy="40" r={r} fill="none"
                stroke={color} strokeWidth="8"
                strokeDasharray={`${filled} ${circ}`}
                strokeLinecap="round"
                transform="rotate(-90 40 40)"
                style={{ transition: "stroke-dasharray 0.6s ease" }}
            />
            <text x="40" y="44" textAnchor="middle" fontSize="16" fontWeight="700" fill={color}>
                {score}
            </text>
        </svg>
    );
}

export function HealthCard({ config, healthContext, isBrandNew = false, locale }: HealthCardProps) {
    if (isBrandNew) {
        return (
            <div className="rounded-2xl border border-border bg-(--card-bg) shadow-(--card-shadow) p-6">
                <div className="flex items-center gap-2.5 mb-4">
                    <div className="w-8 h-8 rounded-lg bg-violet-100 flex items-center justify-center">
                        <Rocket className="w-4 h-4 text-violet-700" />
                    </div>
                    <h3 className="text-base font-semibold text-foreground">
                        {t(STRINGS.command_center.health_new_store_heading, locale)}
                    </h3>
                </div>
                <p className="text-sm text-muted-foreground mb-5">
                    {t(STRINGS.command_center.health_new_store_body, locale)}
                </p>
                <Link
                    href="/store/onboarding"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-foreground px-4 py-2 text-sm font-semibold text-background shadow-(--card-shadow) transition-all duration-150 hover:-translate-y-px hover:shadow-(--card-shadow-hover)"
                >
                    {t(STRINGS.command_center.health_get_started, locale)} <ArrowRight className="w-3.5 h-3.5 rtl:-scale-x-100" />
                </Link>
            </div>
        );
    }

    const report = runHealthChecks(config ?? emptyStoreConfigV2(), healthContext);
    const { score, checks } = report;

    // Every failing or warning check counts; only the top 4 are listed here
    // (the full list lives in the editor). The report is already ordered
    // fail → warn → pass.
    const openChecks = checks.filter((c) => c.status !== "pass");
    const issues = openChecks.slice(0, 4);
    // Only checks that stop Publish are "before launch"; the rest are
    // suggestions. Same rule the editor's Publish button and badge use, so
    // the hub never says "launch-ready" and "must fix before launch" at once.
    const blockingCount = blockingChecks(report).length;
    const suggestionCount = openChecks.length - blockingCount;
    // Faults that don't stop Publish (e.g. unreadable colours) are still
    // faults: name them as problems, not suggestions.
    const problemCount = openChecks.filter((c) => c.status === "fail" && c.blocks_publish !== true).length;
    const band = healthBand(report);
    const label = BAND_LABEL[band];

    return (
        <div className="rounded-2xl border border-border bg-(--card-bg) shadow-(--card-shadow) p-6">
            <div className="flex items-center gap-2.5 mb-4">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center">
                    <HeartPulse className="w-4 h-4 text-emerald-700" />
                </div>
                <h3 className="text-base font-semibold text-foreground">
                    {t(STRINGS.command_center.health_heading, locale)}
                </h3>
            </div>

            <div className="flex items-start gap-4 mb-5">
                <ScoreRing score={score} color={BAND_COLOR[band]} />
                <div className="flex flex-col justify-center gap-1">
                    <p className="text-sm font-semibold text-foreground">{t(label, locale)}</p>
                    <p className="text-xs text-muted-foreground">
                        {blockingCount > 0
                            ? tFormat(
                                  blockingCount === 1
                                      ? STRINGS.command_center.health_items_to_address_one
                                      : STRINGS.command_center.health_items_to_address_other,
                                  locale,
                                  { n: blockingCount },
                              )
                            : problemCount > 0
                              ? tFormat(
                                    problemCount === 1
                                        ? STRINGS.command_center.health_problems_one
                                        : STRINGS.command_center.health_problems_other,
                                    locale,
                                    { n: problemCount },
                                )
                              : suggestionCount > 0
                              ? tFormat(
                                    suggestionCount === 1
                                        ? STRINGS.command_center.health_suggestions_one
                                        : STRINGS.command_center.health_suggestions_other,
                                    locale,
                                    { n: suggestionCount },
                                )
                              : t(STRINGS.command_center.health_all_passing_detail, locale)}
                    </p>
                </div>
            </div>

            {issues.length > 0 && (
                <div className="space-y-2">
                    {issues.map((check) => (
                        <div key={check.id} className="flex items-start gap-2.5 p-2.5 rounded-xl bg-muted/40 border border-border/50">
                            <AlertTriangle
                                className={
                                    check.status === "fail"
                                        ? "w-4 h-4 text-rose-500 mt-0.5 shrink-0"
                                        : "w-4 h-4 text-amber-500 mt-0.5 shrink-0"
                                }
                            />
                            <p className="text-xs text-foreground flex-1">
                                {checkCopyMessage(check.id, check.message ?? check.id, locale, check.status, check.reason)}
                                {check.fix_action?.go_to.kind === "section" ? (
                                    <span className="block text-[11px] text-muted-foreground">
                                        {tFormat(STRINGS.health.on_page, locale, {
                                            page: getPageLabel(check.fix_action.go_to.page_id, locale),
                                        })}
                                    </span>
                                ) : null}
                            </p>
                            <Link
                                href={fixHref(check.fix_action)}
                                /* The chip stays a compact "Fix"; the specific localized
                                 * action ("Edit privacy policy") is exposed as its
                                 * accessible name so the target is never ambiguous. */
                                aria-label={checkCopyFixLabel(check.id, check.fix_action?.label, locale, check.status, check.reason)}
                                title={checkCopyFixLabel(check.id, check.fix_action?.label, locale, check.status, check.reason)}
                                className="shrink-0 rounded-lg bg-(--background-soft) px-2 py-1 text-[10px] font-semibold text-muted-foreground transition-colors hover:bg-black/5 hover:text-foreground"
                            >
                                {t(STRINGS.command_center.health_fix, locale)}
                            </Link>
                        </div>
                    ))}
                </div>
            )}

            {issues.length === 0 && (
                <div className="flex items-center gap-2 text-emerald-600">
                    <CheckCircle2 className="w-4 h-4" />
                    <span className="text-xs font-medium">
                        {t(STRINGS.command_center.health_all_passing, locale)}
                    </span>
                </div>
            )}

            <Link
                href="/store/edit?tab=health"
                className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
            >
                {t(STRINGS.command_center.health_full_checklist, locale)} <ArrowRight className="w-3 h-3 rtl:-scale-x-100" />
            </Link>
        </div>
    );
}
