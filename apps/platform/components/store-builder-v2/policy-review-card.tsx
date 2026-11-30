"use client";

// =====================================================================
// PolicyReviewCard — where a policy page's text stands
// =====================================================================
// On the four policy pages, policy_content shows either the merchant's own
// text or the policy written from the shop's settings (shared/
// policy-pages). This card sits above the section's fields, says which one
// shoppers see, and offers the next step:
//   - written from settings, not read yet → accept it (stamps
//     `reviewed_at`; Store health and the launch steps count the page from
//     then on), or copy it into the fields to write their own;
//   - written from settings, accepted → write their own;
//   - their own text → go back to the text written from settings.
// =====================================================================

import type { ReactElement } from "react";
import { Check, FileText, PenLine, RotateCcw } from "lucide-react";
import {
    FLAT_DELIVERY_FEE_IQD,
    FREE_DELIVERY_THRESHOLD_IQD,
    formatIqdNumber,
    type LocaleCode,
    type SectionInstance,
} from "@scheniders/shared";
import {
    buildPolicyI18n,
    hasMerchantPolicyText,
    hasReturnWindow,
    policyReviewState,
    usesPlatformDeliveryFee,
    type PolicyFacts,
    type PolicyKind,
} from "@scheniders/shared/policy-pages";
import { STRINGS, t, tFormat } from "@/lib/editor-i18n";
import { useEditorStoreLocales } from "@/lib/editor-store-locales-context";
import { cn } from "@/lib/utils";

export interface PolicyReviewCardProps {
    kind: PolicyKind;
    instance: SectionInstance;
    onChange: (next: SectionInstance) => void;
    facts: PolicyFacts;
    /** Editor chrome language. */
    locale: LocaleCode;
    /** The accept stamp's clock; injected by tests. */
    now?: () => Date;
}

const BUTTON =
    "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors";

export function PolicyReviewCard({
    kind,
    instance,
    onChange,
    facts,
    locale,
    now = () => new Date(),
}: PolicyReviewCardProps): ReactElement {
    const storeLocales = useEditorStoreLocales();
    const state = policyReviewState(instance.base);
    const setBase = (patch: Record<string, unknown>): void =>
        onChange({ ...instance, base: { ...instance.base, ...patch } });

    if (state === "own") {
        return (
            <div
                data-testid="policy-review-card"
                data-state="own"
                className="mb-3 space-y-2 rounded-xl border border-(--card-border) bg-(--background-soft) p-3"
            >
                <p className="flex items-center gap-1.5 text-sm font-semibold">
                    <PenLine className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    {t(STRINGS.policy_review.own_title, locale)}
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                    {t(STRINGS.policy_review.own_body, locale)}
                </p>
                <button
                    type="button"
                    data-testid="policy-review-use-built"
                    onClick={() => setBase({ heading_i18n: {}, body_md_i18n: {} })}
                    className={cn(BUTTON, "border border-(--card-border) bg-(--card-bg) hover:border-(--border-hover)")}
                >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    {t(STRINGS.policy_review.use_built, locale)}
                </button>
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                    {t(STRINGS.policy_review.use_built_hint, locale)}
                </p>
            </div>
        );
    }

    const pending = state === "pending";
    const writeOwn = (): void => {
        const copy = buildPolicyI18n(kind, facts, storeLocales);
        setBase({
            // A heading of their own stays; the body starts from the text
            // shoppers see now.
            heading_i18n: hasMerchantPolicyText(instance.base.heading_i18n)
                ? instance.base.heading_i18n
                : copy.heading_i18n,
            body_md_i18n: copy.body_md_i18n,
        });
    };

    return (
        <div
            data-testid="policy-review-card"
            data-state={state}
            className={cn(
                "mb-3 space-y-2 rounded-xl border p-3",
                pending
                    ? "border-amber-300/70 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10"
                    : "border-(--card-border) bg-(--background-soft)",
            )}
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-sm font-semibold">
                    <FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    {t(STRINGS.policy_review.built_title, locale)}
                </p>
                <span
                    data-testid="policy-review-status"
                    className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                        pending
                            ? "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200"
                            : "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200",
                    )}
                >
                    {pending ? null : <Check className="h-3 w-3" aria-hidden="true" />}
                    {t(pending ? STRINGS.policy_review.status_pending : STRINGS.policy_review.status_accepted, locale)}
                </span>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
                {t(STRINGS.policy_review.built_body, locale)}
            </p>
            {kind === "shipping" && usesPlatformDeliveryFee(facts) ? (
                <p data-testid="policy-review-default-fees" className="text-xs leading-relaxed text-foreground/80">
                    {tFormat(STRINGS.policy_review.default_fees, locale, {
                        fee: formatIqdNumber(FLAT_DELIVERY_FEE_IQD),
                        free: formatIqdNumber(FREE_DELIVERY_THRESHOLD_IQD),
                    })}
                </p>
            ) : null}
            {kind === "returns" && !hasReturnWindow(facts) ? (
                <p data-testid="policy-review-returns-hint" className="text-xs leading-relaxed text-foreground/80">
                    {t(STRINGS.policy_review.returns_no_window, locale)}
                </p>
            ) : null}
            {pending ? (
                <p className="text-xs leading-relaxed text-foreground/80">
                    {t(STRINGS.policy_review.pending_hint, locale)}
                </p>
            ) : null}
            <div className="flex flex-wrap gap-2 pt-1">
                {pending ? (
                    <button
                        type="button"
                        data-testid="policy-review-accept"
                        onClick={() => setBase({ reviewed_at: now().toISOString() })}
                        className={cn(BUTTON, "bg-primary text-primary-foreground hover:bg-primary/90")}
                    >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        {t(STRINGS.policy_review.accept, locale)}
                    </button>
                ) : null}
                <button
                    type="button"
                    data-testid="policy-review-write-own"
                    onClick={writeOwn}
                    className={cn(BUTTON, "border border-(--card-border) bg-(--card-bg) hover:border-(--border-hover)")}
                >
                    <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
                    {t(STRINGS.policy_review.write_own, locale)}
                </button>
            </div>
            <p className="text-[11px] leading-relaxed text-muted-foreground">
                {t(STRINGS.policy_review.write_own_hint, locale)}
            </p>
        </div>
    );
}
