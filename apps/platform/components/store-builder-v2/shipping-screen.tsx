"use client";

// =====================================================================
// ShippingScreen — what a customer is charged for delivery
// =====================================================================
// Edits config.commerce.shipping, which the storefront cart, the checkout
// summary and the order record all read through `computeDeliveryFee`.
//
// The screen is organised around the three answers a merchant actually has
// — delivery is free, it costs one amount, or it depends where you live —
// rather than around the shape of the stored config. The config shape is
// unchanged, so every existing store keeps rendering exactly as before:
//
//   free           default_rate.fee_iqd = 0        (computeDeliveryFee → 0)
//   flat           default_rate.fee_iqd = N
//   by_governorate default_rate + rates[CODE] overrides
//   unset          no config at all
//
// A paid answer always keeps its fee: the fee box can be emptied to type a
// new one, but nothing is saved until it holds a number. Saved without it,
// every governorate with no fee of its own would pay the platform's
// fallback below.
//
// `unset` is shown, not hidden. A store with nothing configured falls back
// to a flat 5,000 IQD with free delivery over 75,000 — platform defaults the
// merchant never chose, and on a catalogue where two items clear 75,000 that
// quietly gives away the delivery on the largest orders.
//
// The preview strip prices a real basket with `computeDeliveryFee` itself,
// so what this screen promises and what checkout charges cannot drift apart.
//
// Fees only. Free delivery over an amount is an offer (the offer builder's
// delivery offers), and the delivery time and the open-before-paying promise
// are no longer set here: the store keeps reading whatever a store already
// holds for them (commerce.delivery_promise, a rate's eta_hours,
// commerce.returns_policy.inspect_before_paying), untouched by this screen.
// =====================================================================

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check } from "lucide-react";
import { IRAQ_GOVERNORATES, computeDeliveryFee } from "@scheniders/shared";
import type {
    GovernorateShippingConfig,
    GovernorateShippingRate,
    GovernorateCode,
} from "@scheniders/shared";
import { cn } from "@/lib/utils";
import { STRINGS, t, tFormat } from "@/lib/editor-i18n";
import { useResolvedEditorLocale } from "@/lib/editor-locale-context";
import type { UseStoreBuilderV2Return } from "@/hooks/use-store-builder-v2";
import { ScreenHeader } from "./screen-header";
import { ShippingFeeInput } from "./shipping-fee-input";
import { shippingModeOf, type ShippingMode } from "@/lib/shipping-mode";
import { useGuideSetup } from "@/components/merchant-guide/guide-setup-store";

export interface ShippingScreenProps {
    builder: UseStoreBuilderV2Return;
    onClose: () => void;
}

/**
 * The rate an answer or an edit writes: its fee over every other field the
 * stored rate holds, with no free-delivery threshold. Free delivery over an
 * amount is an offer now (the offer builder), so a fee set here leaves no
 * hidden threshold behind that this screen could not show. A fee decides
 * what delivery costs, not how long it takes, so the time a rate carries
 * (eta_hours) stays where it is.
 */
function withFee(rate: GovernorateShippingRate | undefined, fee: number): GovernorateShippingRate {
    const { free_threshold_iqd: _threshold, ...kept } = rate ?? { fee_iqd: fee };
    void _threshold;
    return { ...kept, fee_iqd: fee };
}

/** The baskets the preview strip prices. Small enough to read at a glance. */
const PREVIEW_BASKETS = [30_000, 80_000] as const;

// h-11 is 44px: the minimum touch target, which matters because the builder
// also runs in the mobile editor shell.
const inputCls =
    "text-foreground placeholder:text-muted-foreground h-11 w-28 rounded-lg border border-(--card-border) bg-background px-2.5 text-sm tabular-nums transition-colors focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-40";

export function ShippingScreen({
    builder,
    onClose,
}: ShippingScreenProps): React.ReactElement {
    const locale = useResolvedEditorLocale();
    const s = STRINGS.advanced_chrome;
    const shipping: GovernorateShippingConfig =
        builder.config.commerce?.shipping ?? {};
    const rates = shipping.rates ?? {};
    const def = shipping.default_rate;
    const storedMode = shippingModeOf(builder.config.commerce?.shipping);
    // "By governorate" with no override typed yet is stored exactly like flat
    // (default_rate only), so the stored config alone can never show its table.
    // Remember the merchant's pick here, in the UI only: nothing extra is
    // written to the config, and the pick is dropped when another answer is chosen.
    const [pickedByGovernorate, setPickedByGovernorate] = useState(false);
    const mode: ShippingMode =
        pickedByGovernorate && (storedMode === "flat" || storedMode === "free")
            ? "by_governorate"
            : storedMode;

    // The setup guide's delivery prices walk moves on from the answer picked here.
    const setGuideShipping = useGuideSetup((st) => st.setEditorShipping);
    useEffect(() => {
        setGuideShipping(mode);
    }, [mode, setGuideShipping]);
    useEffect(() => () => setGuideShipping(null), [setGuideShipping]);

    // Remembers the fee while the merchant is on "free", so switching back to
    // a paid mode restores what they had instead of an empty box.
    const [lastFee, setLastFee] = useState<number>(
        typeof def?.fee_iqd === "number" && def.fee_iqd > 0 ? def.fee_iqd : 5000,
    );

    const setShipping = useCallback(
        (next: GovernorateShippingConfig | undefined): void => {
            builder.setConfig(
                (prev) => ({
                    ...prev,
                    commerce: { ...prev.commerce, shipping: next },
                }),
                tFormat(STRINGS.history.edit_named, locale, { name: t(s.ship_heading, locale) }),
            );
        },
        [builder, locale, s],
    );

    const chooseMode = (next: ShippingMode): void => {
        setPickedByGovernorate(next === "by_governorate");
        if (next === "free") {
            if (typeof def?.fee_iqd === "number" && def.fee_iqd > 0) {
                setLastFee(def.fee_iqd);
            }
            // Free is a fee of zero and no other price: a per-governorate
            // override under a free rate would be dead config that reappears
            // if the merchant ever switches back. The overrides go with their
            // times: a row without a fee would charge nothing
            // (computeDeliveryFee) and read as per-governorate.
            setShipping({ default_rate: withFee(def, 0) });
            return;
        }
        if (next === "flat") {
            setShipping({
                default_rate: withFee(def, def?.fee_iqd && def.fee_iqd > 0 ? def.fee_iqd : lastFee),
            });
            return;
        }
        // by_governorate keeps the default rate and opens the per-governorate
        // table; existing overrides (if any) survive the switch.
        setShipping({
            default_rate: withFee(def, def?.fee_iqd ?? lastFee),
            ...(Object.keys(rates).length > 0 ? { rates } : {}),
        });
    };

    // Edits write over the stored rate (withFee), so a fee typed keeps the
    // rest of it. Only the answers above decide whether delivery is charged
    // at all: an empty fee box writes nothing (ShippingFeeInput).
    const setDefaultFee = (fee: number): void => {
        setShipping({ ...shipping, default_rate: withFee(def, fee) });
    };

    /** A governorate's own fee typed, over its own rate; a governorate
     *  charged the default fee gets a rate of its own. */
    const setRateFee = (code: GovernorateCode, fee: number): void => {
        setShipping({ ...shipping, rates: { ...rates, [code]: withFee(rates[code], fee) } });
    };

    /**
     * A governorate's own fee left empty: it is charged the default rate
     * again, as «الافتراضي» in the box says. Its own rate goes, the time on
     * it too, as when one fee or free drops every governorate's rate: a
     * governorate's time is the time on the rate it is charged with.
     */
    const clearRate = (code: GovernorateCode): void => {
        const nextRates = { ...rates };
        delete nextRates[code];
        setShipping({ ...shipping, rates: nextRates });
    };

    /**
     * Priced with the same function checkout uses. Baghdad and the dearest
     * other governorate, because those are the two numbers that differ.
     */
    const preview = useMemo(() => {
        const dearest = IRAQ_GOVERNORATES.map((g) => g.code as GovernorateCode)
            .map((code) => ({
                code,
                fee: computeDeliveryFee(PREVIEW_BASKETS[0], 1, {
                    shipping,
                    governorate: code,
                }),
            }))
            .sort((a, b) => b.fee - a.fee)[0];
        return PREVIEW_BASKETS.map((basket) => ({
            basket,
            baghdad: computeDeliveryFee(basket, 1, {
                shipping,
                governorate: "BG" as GovernorateCode,
            }),
            dearest: computeDeliveryFee(basket, 1, {
                shipping,
                governorate: dearest?.code,
            }),
            dearestCode: dearest?.code,
        }));
    }, [shipping]);
    // With no free-delivery threshold every basket pays the same, so one
    // line says it; the baskets only show when what is stored makes them differ.
    const sameForAnyBasket = preview.every(
        (row) => row.baghdad === preview[0]?.baghdad && row.dearest === preview[0]?.dearest,
    );

    const govName = (g: (typeof IRAQ_GOVERNORATES)[number]): string =>
        locale === "en" ? g.name_en : locale === "ku" ? g.name_ku : g.name;

    const fmt = (n: number): string => n.toLocaleString("en-US");

    const modes: { id: Exclude<ShippingMode, "unset">; label: string; hint: string }[] =
        [
            { id: "free", label: t(s.ship_mode_free, locale), hint: t(s.ship_mode_free_hint, locale) },
            { id: "flat", label: t(s.ship_mode_flat, locale), hint: t(s.ship_mode_flat_hint, locale) },
            { id: "by_governorate", label: t(s.ship_mode_by_gov, locale), hint: t(s.ship_mode_by_gov_hint, locale) },
        ];

    return (
        <div
            data-testid="shipping-screen"
            data-shipping-mode={mode}
            className="flex h-full w-full flex-col bg-background"
        >
            <ScreenHeader
                setting="shipping"
                subtitle={t(s.ship_intro, locale)}
                onBack={onClose}
                backTestId="shipping-close"
            />

            <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-5 *:max-w-3xl">

                {mode === "unset" && (
                    <p
                        data-testid="shipping-unset-warning"
                        className="flex max-w-prose items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200"
                    >
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        {t(s.ship_unset_warning, locale)}
                    </p>
                )}

                {/* The three answers. */}
                <div className="grid gap-2 sm:grid-cols-3" data-guide="shipping-modes">
                    {modes.map((m) => {
                        const active = mode === m.id;
                        return (
                            <button
                                key={m.id}
                                type="button"
                                data-testid={`shipping-mode-${m.id}`}
                                aria-pressed={active}
                                onClick={() => chooseMode(m.id)}
                                className={cn(
                                    "relative rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                                    active
                                        ? "border-primary bg-primary/5"
                                        : "border-(--card-border) bg-(--card-bg) hover:border-primary/40",
                                )}
                            >
                                {/* The tick carries the selection too: border
                                    and tint alone are colour-only meaning. It sits
                                    in the corner so title and hint keep one edge. */}
                                {active && (
                                    <Check
                                        className="absolute right-3 top-3.5 h-3.5 w-3.5 text-primary"
                                        aria-hidden="true"
                                    />
                                )}
                                <span className="block pr-5 text-sm font-semibold text-foreground">
                                    {m.label}
                                </span>
                                <span className="mt-0.5 block text-xs text-foreground/70">
                                    {m.hint}
                                </span>
                            </button>
                        );
                    })}
                </div>

                {/* The fee, for the two modes that charge one. */}
                {(mode === "flat" || mode === "by_governorate") && (
                    <section data-guide="shipping-fee" className="rounded-xl border border-(--card-border) bg-(--card-bg) p-4">
                        <h3 className="text-left! mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            {mode === "flat"
                                ? t(s.ship_fee_label, locale)
                                : t(s.ship_default_fee, locale)}
                        </h3>
                        <div className="flex flex-wrap items-end gap-4">
                            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                                {/* With one fee the heading already says it. */}
                                <span className={mode === "flat" ? "sr-only" : undefined}>
                                    {t(s.ship_fee_label, locale)}
                                </span>
                                <ShippingFeeInput
                                    testId="shipping-default-fee"
                                    fee={def?.fee_iqd}
                                    onFee={setDefaultFee}
                                    placeholder="5000"
                                    className={inputCls}
                                />
                            </label>
                        </div>
                    </section>
                )}

                {/* Per-governorate overrides, only where they mean something. */}
                {mode === "by_governorate" && (
                    <section className="rounded-xl border border-(--card-border) bg-(--card-bg) p-4">
                        <h3 className="text-left! mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            {t(s.ship_override_col, locale)}
                        </h3>
                        <ul className="flex flex-col divide-y divide-(--card-border)">
                            {IRAQ_GOVERNORATES.map((g) => {
                                const code = g.code as GovernorateCode;
                                const rate = rates[code];
                                return (
                                    <li
                                        key={code}
                                        data-testid={`shipping-gov-${code}`}
                                        className="flex flex-wrap items-center gap-3 py-2"
                                    >
                                        <span className="w-32 shrink-0 text-sm text-foreground">
                                            {govName(g)}
                                        </span>
                                        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                            {t(s.ship_fee_label, locale)}
                                            <ShippingFeeInput
                                                testId={`shipping-fee-${code}`}
                                                fee={rate?.fee_iqd}
                                                onFee={(fee) => setRateFee(code, fee)}
                                                onEmpty={() => clearRate(code)}
                                                placeholder={t(s.ship_override_placeholder, locale)}
                                                className={inputCls}
                                            />
                                        </label>
                                    </li>
                                );
                            })}
                        </ul>
                    </section>
                )}

                {/* Priced by computeDeliveryFee — the function checkout calls. */}
                <section
                    data-testid="shipping-preview"
                    className="rounded-xl border border-(--card-border) bg-(--card-bg) p-4"
                >
                    <h3 className="text-left! mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {t(s.ship_preview_heading, locale)}
                    </h3>
                    {preview.every((row) => row.baghdad === 0 && row.dearest === 0) ? (
                        <p data-testid="shipping-preview-free-everywhere" className="text-left! text-sm font-semibold text-foreground">
                            {t(s.ship_preview_free_everywhere, locale)}
                        </p>
                    ) : (
                    <ul className="flex flex-col gap-1.5 text-sm tabular-nums">
                        {(sameForAnyBasket ? preview.slice(0, 1) : preview).map((row) => (
                            <li
                                key={row.basket}
                                data-testid={`shipping-preview-${row.basket}`}
                                className="flex flex-wrap items-baseline gap-x-3 gap-y-1"
                            >
                                {!sameForAnyBasket && (
                                    <span className="text-xs text-muted-foreground">
                                        {t(s.ship_preview_basket, locale).replace(
                                            "{n}",
                                            fmt(row.basket),
                                        )}
                                    </span>
                                )}
                                <span className="font-semibold text-foreground">
                                    {IRAQ_GOVERNORATES[0] ? govName(IRAQ_GOVERNORATES[0]) : "BG"}:{" "}
                                    {row.baghdad === 0
                                        ? t(s.ship_preview_free, locale)
                                        : fmt(row.baghdad)}
                                </span>
                                {row.dearestCode && row.dearest !== row.baghdad && (
                                    <span className="font-semibold text-foreground">
                                        {govName(
                                            IRAQ_GOVERNORATES.find(
                                                (g) => g.code === row.dearestCode,
                                            ) ?? IRAQ_GOVERNORATES[0],
                                        )}
                                        :{" "}
                                        {row.dearest === 0
                                            ? t(s.ship_preview_free, locale)
                                            : fmt(row.dearest)}
                                    </span>
                                )}
                            </li>
                        ))}
                    </ul>
                    )}
                </section>
            </div>
        </div>
    );
}
