"use client";

// =====================================================================
// DiscountsScreen — coupon / discount codes (discount engine R3)
// =====================================================================
// Edits config.commerce.discounts. The storefront cart + checkout preview a
// code and the SERVER re-validates + records the authoritative discount_amount
// (computeDiscount). Codes are case-insensitive; percent codes can cap with a
// max discount; either kind can require a minimum subtotal.
//
// A code is at most DISCOUNT_CODE_MAX_LENGTH characters (checkout refuses a
// longer one); a longer code saved before the limit loads as it is, with a
// line saying to shorten it, and the cart treats it as not valid.
//
// Use limits: each customer once by phone (on unless switched off, also for
// codes saved before the switch existed) and an optional total cap. The
// checkout's database call counts and enforces them; each row shows how many
// times its code was used (useCouponUsage).
// =====================================================================

import { useCallback } from "react";
import { Switch } from "@scheniders/ui/switch";
import { Plus, Trash2, Ticket } from "lucide-react";
import {
    DISCOUNT_CODE_MAX_LENGTH,
    DISCOUNT_MAX_USES,
    discountCodeFits,
    discountCodeKey,
    discountUsageLimits,
    type DiscountCode,
    type LocaleCode,
    type StoreConfigV2,
} from "@scheniders/shared";
import { cn } from "@/lib/utils";
import { STRINGS, t, tFormat, timesCount } from "@/lib/editor-i18n";
import { useResolvedEditorLocale } from "@/lib/editor-locale-context";
import type { UseStoreBuilderV2Return } from "@/hooks/use-store-builder-v2";
import { ScreenHeader, screenHeaderActionCls, settingSwitchCls } from "./screen-header";
import { removeWithUndo } from "./undo-toast";
import { useCouponUsage } from "./use-coupon-usage";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { useLanguage } from "@/hooks/use-language";
import { useUpgradeStore } from "@/store/use-upgrade-store";
import { PlanLockedRow } from "@/components/plans/plan-gate";
import { START_ACTIVE_CODES } from "./setting-plan";

export interface DiscountsScreenProps {
    builder: UseStoreBuilderV2Return;
    tenantId: string;
    onClose: () => void;
}

/** Parse an input to a non-negative number, or undefined when blank/invalid. */
function num(v: string): number | undefined {
    const t = v.trim();
    if (t === "") return undefined;
    const n = Number(t);
    return Number.isFinite(n) && n >= 0 ? n : undefined;
}

/** Parse a use cap: whole uses (a fraction rounds down, a negative is 0, more
 *  than DISCOUNT_MAX_USES is held to it, as checkout refuses a bigger cap), or
 *  undefined when blank, which means no cap. */
function parseUseCap(v: string): number | undefined {
    const t = v.trim();
    if (t === "") return undefined;
    const n = Number(t);
    return Number.isFinite(n) ? Math.min(DISCOUNT_MAX_USES, Math.max(0, Math.floor(n))) : undefined;
}

/** «انستعمل 37 مرة من 200», or just the count when there is no cap. */
function usageText(used: number, maxUses: number | null, locale: LocaleCode): { text: string; full: boolean } {
    const A = STRINGS.advanced_chrome;
    const full = maxUses !== null && used >= maxUses;
    const times = timesCount(used, locale);
    const text =
        used === 0
            ? t(A.disc_usage_none, locale)
            : maxUses === null
              ? tFormat(A.disc_usage_count, locale, { times })
              : tFormat(A.disc_usage_of, locale, { times, count: used, max: maxUses });
    return { text: full ? `${text} · ${t(A.disc_usage_full, locale)}` : text, full };
}

/** Where the cart page's box for codes is switched on, while it is off. */
function hiddenCodeBox(config: StoreConfigV2): (string | number)[] | null {
    const page = config.pages.findIndex((p) => p.page_id === "cart");
    const section = config.pages[page]?.sections.findIndex((s) => s.type === "cart_summary" && s.enabled !== false) ?? -1;
    if (section < 0 || config.pages[page].sections[section].base.show_promo_input === true) return null;
    return ["pages", page, "sections", section, "base", "show_promo_input"];
}

const inputCls =
    "text-foreground placeholder:text-muted-foreground rounded-lg border border-(--card-border) bg-background px-2.5 py-1.5 text-sm tabular-nums transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30";

export function DiscountsScreen({
    builder,
    tenantId,
    onClose,
}: DiscountsScreenProps): React.ReactElement {
    const locale = useResolvedEditorLocale();
    const discounts: DiscountCode[] = builder.config.commerce?.discounts ?? [];
    const usage = useCouponUsage(tenantId);
    // Start runs one code at a time (plans phase 2, round 4). New codes are
    // saved switched off at the limit; switching a second one on opens the
    // upgrade panel. Codes on from the trial keep working (freeze).
    const { t: tPlan } = useLanguage();
    const moreCodes = usePlanFeature("store.discounts").allowed;
    const showUpgrade = useUpgradeStore((s) => s.show);
    const onCount = discounts.filter((d) => d.enabled !== false).length;
    const atCodeLimit = !moreCodes && onCount >= START_ACTIVE_CODES;
    const codeBox = discounts.some((d) => d.enabled !== false && discountCodeKey(d.code) !== "")
        ? hiddenCodeBox(builder.config)
        : null;

    const setDiscounts = useCallback(
        (next: DiscountCode[]): void => {
            builder.setConfig(
                (prev) => ({
                    ...prev,
                    commerce: { ...prev.commerce, discounts: next },
                }),
                tFormat(STRINGS.history.edit_named, locale, { name: t(STRINGS.advanced_chrome.disc_heading, locale) }),
            );
        },
        [builder, locale],
    );

    const addRow = (): void =>
        setDiscounts([
            ...discounts,
            { code: "", kind: "percent", value: 10, enabled: !atCodeLimit },
        ]);
    const updateRow = (i: number, patch: Partial<DiscountCode>): void => {
        if (patch.enabled === true && discounts[i]?.enabled === false && atCodeLimit) {
            showUpgrade("store.discounts");
            return;
        }
        setDiscounts(discounts.map((d, idx) => (idx === i ? { ...d, ...patch } : d)));
    };
    const removeRow = (i: number): void =>
        removeWithUndo(discounts, i, setDiscounts, {
            title: t(STRINGS.advanced_chrome.disc_removed, locale),
            hint: t(STRINGS.advanced_chrome.row_removed_hint, locale),
            restoreLabel: t(STRINGS.advanced_chrome.disc_restore, locale),
        });

    return (
        <div
            data-testid="discounts-screen"
            className="flex h-full w-full flex-col bg-background"
        >
            <ScreenHeader
                setting="discounts"
                subtitle={t(STRINGS.advanced_chrome.disc_intro, locale)}
                onBack={onClose}
                backTestId="discounts-close"
                actions={
                    <>
                        <button
                            type="button"
                            data-testid="discounts-add"
                            onClick={addRow}
                            className={screenHeaderActionCls}
                        >
                            <Plus className="h-3.5 w-3.5" />
                            {t(STRINGS.advanced_chrome.disc_add_code, locale)}
                        </button>
                    </>
                }
            />

            <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-5 *:max-w-3xl">

                {discounts.length > 0 && usage.isError && (
                    <p
                        role="alert"
                        data-testid="discounts-usage-error"
                        className="flex items-center gap-2 text-xs text-red-600 dark:text-red-400"
                    >
                        {t(STRINGS.advanced_chrome.disc_usage_error, locale)}
                        <button
                            type="button"
                            onClick={() => void usage.refetch()}
                            className="font-semibold underline underline-offset-2"
                        >
                            {t(STRINGS.advanced_chrome.disc_usage_retry, locale)}
                        </button>
                    </p>
                )}

                {codeBox && (
                    <div
                        data-testid="discounts-no-box"
                        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[13px] text-amber-900 dark:text-amber-200"
                    >
                        <p className="min-w-0 flex-1 basis-64 text-left!">{t(STRINGS.advanced_chrome.disc_no_box, locale)}</p>
                        <button
                            type="button"
                            data-testid="discounts-show-box"
                            onClick={() => builder.patchField(codeBox, true)}
                            className="inline-flex h-8 shrink-0 items-center rounded-lg bg-foreground px-3 text-xs font-semibold text-background transition-opacity hover:opacity-85"
                        >
                            {t(STRINGS.advanced_chrome.disc_show_box, locale)}
                        </button>
                    </div>
                )}

                {atCodeLimit && (
                    <PlanLockedRow
                        feature="store.discounts"
                        body={tPlan(
                            onCount > START_ACTIVE_CODES ? "gate.store.discounts.frozen" : "gate.store.discounts.row",
                        )}
                    />
                )}

                {discounts.length === 0 ? (
                    <button
                        type="button"
                        onClick={addRow}
                        data-testid="discounts-empty-add"
                        className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-(--card-border) bg-(--background-soft) py-10 text-sm text-muted-foreground transition-colors hover:border-(--border-hover) hover:text-foreground"
                    >
                        <Ticket className="h-6 w-6" />
                        {t(STRINGS.advanced_chrome.disc_empty, locale)}
                    </button>
                ) : (
                    <ul className="flex flex-col gap-2.5">
                        {discounts.map((d, i) => {
                            const limits = discountUsageLimits(d);
                            const key = discountCodeKey(d.code);
                            const used =
                                usage.data && key
                                    ? usageText(usage.data[key] ?? 0, limits.maxUses, locale)
                                    : null;
                            return (
                                <li
                                    key={i}
                                    data-testid={`discount-row-${i}`}
                                    className={cn(
                                        "rounded-xl border bg-(--card-bg) p-3",
                                        d.enabled === false
                                            ? "border-(--card-border) opacity-60"
                                            : "border-(--card-border)",
                                    )}
                                >
                                    <div className="flex flex-wrap items-end gap-2.5">
                                        <label className="flex flex-col items-start gap-1 text-left! text-xs text-muted-foreground">
                                        {t(STRINGS.advanced_chrome.disc_code_label, locale)}
                                        <input
                                            type="text"
                                            dir="ltr"
                                            data-testid={`discount-code-${i}`}
                                            maxLength={DISCOUNT_CODE_MAX_LENGTH}
                                            value={d.code}
                                            onChange={(e) =>
                                                updateRow(i, { code: e.target.value })
                                            }
                                            placeholder="SAVE10"
                                            className={cn(inputCls, "w-32 uppercase")}
                                        />
                                        </label>
                                        <label className="flex flex-col items-start gap-1 text-left! text-xs text-muted-foreground">
                                        {t(STRINGS.advanced_chrome.disc_kind_label, locale)}
                                        <select
                                            data-testid={`discount-kind-${i}`}
                                            value={d.kind}
                                            onChange={(e) =>
                                                updateRow(i, {
                                                    kind: e.target.value as DiscountCode["kind"],
                                                })
                                            }
                                            className={inputCls}
                                        >
                                            <option value="percent">{t(STRINGS.advanced_chrome.adv_percent_off, locale)}</option>
                                            <option value="fixed">{t(STRINGS.advanced_chrome.adv_iqd_off, locale)}</option>
                                        </select>
                                        </label>
                                        <label className="flex flex-col items-start gap-1 text-left! text-xs text-muted-foreground">
                                            {t(STRINGS.advanced_chrome.adv_value, locale)}
                                            <input
                                                type="number"
                                                min={0}
                                                dir="ltr"
                                                data-testid={`discount-value-${i}`}
                                                value={d.value}
                                                onChange={(e) =>
                                                    updateRow(i, { value: num(e.target.value) ?? 0 })
                                                }
                                                className={cn(inputCls, "w-20")}
                                            />
                                        </label>
                                        <label className="flex flex-col items-start gap-1 text-left! text-xs text-muted-foreground">
                                            {t(STRINGS.advanced_chrome.disc_min_subtotal, locale)}
                                            <input
                                                type="number"
                                                min={0}
                                                dir="ltr"
                                                data-testid={`discount-min-${i}`}
                                                value={d.min_subtotal_iqd ?? ""}
                                                onChange={(e) =>
                                                    updateRow(i, {
                                                        min_subtotal_iqd: num(e.target.value),
                                                    })
                                                }
                                                placeholder="—"
                                                className={cn(inputCls, "w-24")}
                                            />
                                        </label>
                                        {d.kind === "percent" && (
                                            <label className="flex flex-col items-start gap-1 text-left! text-xs text-muted-foreground">
                                                {t(STRINGS.advanced_chrome.disc_max_off, locale)}
                                                <input
                                                    type="number"
                                                    min={0}
                                                    dir="ltr"
                                                    data-testid={`discount-max-${i}`}
                                                    value={d.max_discount_iqd ?? ""}
                                                    onChange={(e) =>
                                                        updateRow(i, {
                                                            max_discount_iqd: num(e.target.value),
                                                        })
                                                    }
                                                    placeholder="—"
                                                    className={cn(inputCls, "w-24")}
                                                />
                                            </label>
                                        )}
                                        <label className="flex h-[34px] items-center gap-2 text-xs font-medium text-muted-foreground">
                                            {t(STRINGS.advanced_chrome.disc_active, locale)}
                                            <Switch
                                                className={settingSwitchCls}
                                                data-testid={`discount-enabled-${i}`}
                                                checked={d.enabled !== false}
                                                onCheckedChange={(on) =>
                                                    updateRow(i, { enabled: on })
                                                }
                                            />
                                        </label>
                                        <button
                                            type="button"
                                            aria-label={t(STRINGS.advanced_chrome.disc_remove_aria, locale)}
                                            data-testid={`discount-remove-${i}`}
                                            onClick={() => removeRow(i)}
                                            className="mb-px ml-auto inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-rose-50 hover:text-rose-600"
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                    </div>
                                    {!discountCodeFits(d.code) && (
                                        <p
                                            data-testid={`discount-code-too-long-${i}`}
                                            className="mt-2 text-xs font-medium text-amber-700 dark:text-amber-300"
                                        >
                                            {tFormat(STRINGS.advanced_chrome.disc_code_too_long, locale, { max: DISCOUNT_CODE_MAX_LENGTH })}
                                        </p>
                                    )}
                                    <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-(--card-border) pt-2.5">
                                        <label className="flex h-[34px] items-center gap-2 text-xs font-medium text-muted-foreground">
                                            {t(STRINGS.advanced_chrome.disc_once_per_phone, locale)}
                                            <Switch
                                                className={settingSwitchCls}
                                                data-testid={`discount-once-per-phone-${i}`}
                                                checked={limits.oncePerPhone}
                                                onCheckedChange={(on) =>
                                                    updateRow(i, { once_per_phone: on })
                                                }
                                            />
                                        </label>
                                        <label className="flex items-center gap-2 text-xs text-muted-foreground">
                                            {t(STRINGS.advanced_chrome.disc_max_uses, locale)}
                                            <input
                                                type="number"
                                                min={0}
                                                max={DISCOUNT_MAX_USES}
                                                step={1}
                                                dir="ltr"
                                                data-testid={`discount-max-uses-${i}`}
                                                value={d.max_uses ?? ""}
                                                onChange={(e) =>
                                                    updateRow(i, { max_uses: parseUseCap(e.target.value) })
                                                }
                                                placeholder="—"
                                                className={cn(inputCls, "w-20")}
                                            />
                                        </label>
                                        {used && (
                                            <span
                                                data-testid={`discount-usage-${i}`}
                                                className={cn(
                                                    "ml-auto text-xs tabular-nums",
                                                    used.full
                                                        ? "font-medium text-amber-700 dark:text-amber-300"
                                                        : "text-muted-foreground",
                                                )}
                                            >
                                                {used.text}
                                            </span>
                                        )}
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>
        </div>
    );
}
