"use client";

// =====================================================================
// DeliveryTimeCard — how long the shop takes to deliver
// =====================================================================
// Edits config.commerce.delivery_promise: Baghdad, the other governorates,
// and the few whose time differs. Every delivery time the store says (the
// product page, the cart, the policy, the expected day) comes from it
// through governorateDeliveryHours. A shop that set no time says none, so
// the start is one tap, never a promise made for the merchant.
// =====================================================================

import { useId, useState } from "react";
import { X } from "lucide-react";
import { IRAQ_GOVERNORATES, type StoreCommerceConfig } from "@scheniders/shared";
import { governorateLabel } from "@scheniders/shared/governorates";
import { withRoadNow } from "@scheniders/shared/road-notice";
import { baghdadAndProvincesHours, deliveryTimeLine, deliveryTimeWords } from "@scheniders/shared/service-promises";
import { cn } from "@/lib/utils";
import { STRINGS, t as tx, tFormat } from "@/lib/editor-i18n";
import { useEditorLocale } from "@/lib/editor-locale-context";

const S = STRINGS.delivery_times;
/** Most of Iraq is reached in a day, so that is where a shop starts. */
const START_HOURS = 24;
const CHOICES = [12, 24, 48, 72, 96, 120, 168];

export const choiceCls = (on: boolean): string =>
    cn(
        "min-h-9 rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
        on ? "border-foreground bg-foreground text-background" : "border-(--card-border) bg-background text-foreground hover:border-foreground/40",
    );

export const selectCls =
    "h-9 rounded-lg border border-(--card-border) bg-background px-2 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30";

type DeliveryPromise = NonNullable<StoreCommerceConfig["delivery_promise"]>;

export interface DeliveryTimeCardProps {
    commerce: StoreCommerceConfig | undefined;
    onChange: (edit: (commerce: StoreCommerceConfig) => StoreCommerceConfig) => void;
}

/** No time anywhere: the store-wide ones, and any a delivery rate still
 *  carries from before they had a screen of their own. */
export function withoutDeliveryTimes(commerce: StoreCommerceConfig): StoreCommerceConfig {
    const { delivery_promise: _times, ...rest } = commerce;
    void _times;
    const shipping = rest.shipping;
    if (!shipping) return rest;
    const plain = <R extends { eta_hours?: number }>(rate: R): R => {
        const { eta_hours: _eta, ...kept } = rate;
        void _eta;
        return kept as R;
    };
    return {
        ...rest,
        shipping: {
            ...shipping,
            ...(shipping.default_rate ? { default_rate: plain(shipping.default_rate) } : {}),
            ...(shipping.rates
                ? { rates: Object.fromEntries(Object.entries(shipping.rates).map(([k, r]) => [k, r ? plain(r) : r])) }
                : {}),
        },
    };
}

export function DeliveryTimeCard({ commerce, onChange }: DeliveryTimeCardProps): React.ReactElement {
    const locale = useEditorLocale();
    const id = useId();
    const [adding, setAdding] = useState(false);
    const times = baghdadAndProvincesHours(commerce);
    const line = deliveryTimeLine(withRoadNow(commerce, new Date()), locale);
    const isSet = line !== null || times.baghdad !== null || times.provinces !== null;
    const differ = Object.entries(commerce?.delivery_promise?.by_governorate ?? {});

    const save = (patch: Partial<DeliveryPromise>): void =>
        onChange((c) => ({
            ...c,
            delivery_promise: {
                // Setting one time sets both: a shop that names Baghdad's and
                // stays silent on the rest leaves most shoppers guessing.
                baghdad_hours: times.baghdad ?? START_HOURS,
                provinces_hours: times.provinces ?? times.baghdad ?? START_HOURS,
                ...c.delivery_promise,
                ...patch,
            },
        }));
    const saveOne = (code: string, hours: number | null): void => {
        const next = Object.fromEntries(differ.filter(([c]) => c !== code));
        if (hours !== null) next[code] = hours;
        save({ by_governorate: Object.keys(next).length > 0 ? next : undefined });
    };

    const choices = (label: string, value: number | null, testId: string, pick: (h: number) => void) => (
        <div className="flex flex-col gap-2">
            <span id={`${id}-${testId}`} className="text-left! text-sm font-medium text-foreground">{label}</span>
            <div role="group" aria-labelledby={`${id}-${testId}`} className="flex flex-wrap gap-1.5">
                {[...new Set([...CHOICES, ...(value ? [value] : [])])].sort((a, b) => a - b).map((h) => (
                    <button key={h} type="button" aria-pressed={value === h} data-testid={`${testId}-${h}`} onClick={() => pick(h)} className={choiceCls(value === h)}>
                        {deliveryTimeWords(h, locale)}
                    </button>
                ))}
            </div>
        </div>
    );
    const free = IRAQ_GOVERNORATES.filter((g) => g.code !== "BG" && !differ.some(([c]) => c === g.code));

    return (
        <section data-testid="delivery-time-card" className="flex flex-col gap-4 rounded-xl border border-(--card-border) bg-(--card-bg) p-4">
            <div>
                <h3 className="text-left! text-base font-bold text-foreground">{tx(S.promise_title, locale)}</h3>
                <p className="text-left! mt-0.5 text-xs text-muted-foreground">{tx(isSet ? S.promise_hint : S.promise_unset, locale)}</p>
            </div>
            {!isSet ? (
                <button
                    type="button"
                    data-testid="delivery-time-start"
                    onClick={() => save({ baghdad_hours: START_HOURS, provinces_hours: START_HOURS })}
                    className="min-h-11 self-start rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground"
                >
                    {tx(S.promise_start, locale)}
                </button>
            ) : (
                <>
                    {choices(governorateLabel("BG", locale), times.baghdad, "time-baghdad", (h) => save({ baghdad_hours: h }))}
                    {choices(tx(S.promise_rest, locale), commerce?.delivery_promise?.provinces_hours ?? times.provinces, "time-rest", (h) => save({ provinces_hours: h }))}
                    <div className="flex flex-col gap-2">
                        {differ.length > 0 && <span className="text-left! text-sm font-medium text-foreground">{tx(S.promise_differ, locale)}</span>}
                        {differ.map(([code, hours]) => (
                            <div key={code} data-testid={`time-differ-${code}`} className="flex items-center gap-3 rounded-lg bg-(--background-soft) px-3 py-2">
                                <span className="min-w-24 text-left! text-sm font-semibold text-foreground">{governorateLabel(code, locale)}</span>
                                <select
                                    aria-label={governorateLabel(code, locale)}
                                    value={hours}
                                    onChange={(e) => saveOne(code, Number(e.target.value))}
                                    className={selectCls}
                                >
                                    {[...new Set([...CHOICES, hours])].sort((a, b) => a - b).map((h) => (
                                        <option key={h} value={h}>{deliveryTimeWords(h, locale)}</option>
                                    ))}
                                </select>
                                <button
                                    type="button"
                                    aria-label={tFormat(S.remove_closed, locale, { date: governorateLabel(code, locale) })}
                                    onClick={() => saveOne(code, null)}
                                    className="ms-auto grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted"
                                >
                                    <X className="size-4" />
                                </button>
                            </div>
                        ))}
                        {adding ? (
                            <select
                                autoFocus
                                data-testid="time-differ-pick"
                                aria-label={tx(S.promise_add_differ, locale)}
                                value=""
                                onBlur={() => setAdding(false)}
                                onChange={(e) => {
                                    saveOne(e.target.value, Math.max(48, (times.provinces ?? START_HOURS) + 24));
                                    setAdding(false);
                                }}
                                className={cn(selectCls, "self-start")}
                            >
                                <option value="" disabled>{tx(S.promise_pick_gov, locale)}</option>
                                {free.map((g) => (
                                    <option key={g.code} value={g.code}>{governorateLabel(g.code, locale)}</option>
                                ))}
                            </select>
                        ) : free.length > 0 ? (
                            <button type="button" data-testid="time-differ-add" onClick={() => setAdding(true)} className="self-start text-sm font-semibold text-primary underline-offset-4 hover:underline">
                                {tx(S.promise_add_differ, locale)}
                            </button>
                        ) : null}
                    </div>
                    <div className="flex items-end justify-between gap-3 border-t border-(--card-border) pt-3">
                        <div className="min-w-0">
                            <p className="text-left! text-xs text-muted-foreground">{tx(S.shopper_reads, locale)}</p>
                            <p data-testid="delivery-time-line" className="text-left! mt-0.5 text-sm font-semibold text-foreground">{line}</p>
                        </div>
                        <button type="button" data-testid="delivery-time-clear" onClick={() => onChange(withoutDeliveryTimes)} className="min-h-9 shrink-0 rounded-lg px-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
                            {tx(S.promise_clear, locale)}
                        </button>
                    </div>
                </>
            )}
        </section>
    );
}
