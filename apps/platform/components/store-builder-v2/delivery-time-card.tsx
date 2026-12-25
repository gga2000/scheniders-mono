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

import { useState } from "react";
import { Clock, Plus } from "lucide-react";
import { IRAQ_GOVERNORATES, type StoreCommerceConfig } from "@scheniders/shared";
import { governorateLabel } from "@scheniders/shared/governorates";
import { withRoadNow } from "@scheniders/shared/road-notice";
import { baghdadAndProvincesHours, deliveryTimeLine, governorateDeliveryHours } from "@scheniders/shared/service-promises";
import { cn } from "@/lib/utils";
import { STRINGS, t as tx, tFormat } from "@/lib/editor-i18n";
import { useEditorLocale } from "@/lib/editor-locale-context";
import { DeliveryMap, timeColour } from "./delivery-map";
import { DeliveryRoad } from "./delivery-road";

const S = STRINGS.delivery_times;
/** Most of Iraq is reached in a day, so that is where a shop starts. */
const START_HOURS = 24;
const CHOICES = [12, 24, 48, 72, 96, 120, 168];

export const choiceCls = (on: boolean): string =>
    cn(
        "min-h-9 rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
        on ? "border-foreground bg-foreground text-background" : "border-(--card-border) bg-background text-foreground hover:border-foreground/40",
    );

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
    const [adding, setAdding] = useState(false);
    const times = baghdadAndProvincesHours(commerce);
    const now = withRoadNow(commerce, new Date());
    const line = deliveryTimeLine(now, locale);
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

    const rest = commerce?.delivery_promise?.provinces_hours ?? times.provinces;
    const special = [...new Set([...differ.map(([code]) => code), ...(now?.road_now ?? []).flatMap((n) => n.governorates)])];
    const stops = [...new Set([...CHOICES, ...differ.map(([, h]) => h), ...[times.baghdad, rest].filter((h) => h !== null)])].sort((a, b) => a - b);
    const free = IRAQ_GOVERNORATES.filter((g) => g.code !== "BG" && !differ.some(([c]) => c === g.code));
    const addOne = (code: string): void => {
        if (free.some((g) => g.code === code)) saveOne(code, stops.find((h) => h > (rest ?? START_HOURS)) ?? START_HOURS);
        setAdding(false);
    };

    return (
        <section data-testid="delivery-time-card" className="rounded-xl border border-(--card-border) bg-(--card-bg) p-5">
            <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_13rem]">
                <div className="flex min-w-0 flex-col gap-4">
                    <div>
                        <h3 className="text-left! text-lg font-bold text-foreground">{tx(S.promise_title, locale)}</h3>
                        <p className="text-left! mt-0.5 text-pretty text-xs text-muted-foreground">{tx(isSet ? S.promise_hint : S.promise_unset, locale)}</p>
                    </div>
                    {!isSet ? (
                        <button
                            type="button"
                            data-testid="delivery-time-start"
                            onClick={() => save({ baghdad_hours: START_HOURS, provinces_hours: START_HOURS })}
                            className="inline-flex min-h-11 items-center gap-2 self-start rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground"
                        >
                            <Clock className="size-4" aria-hidden="true" />
                            {tx(S.promise_start, locale)}
                        </button>
                    ) : (
                        <div className="flex flex-col gap-3">
                            <DeliveryRoad label={governorateLabel("BG", locale)} value={times.baghdad} stops={stops} locale={locale} testId="time-baghdad" onPick={(h) => save({ baghdad_hours: h })} />
                            <DeliveryRoad label={tx(S.promise_rest, locale)} value={rest} stops={stops} locale={locale} testId="time-rest" onPick={(h) => save({ provinces_hours: h })} />
                            {differ.map(([code, hours]) => (
                                <DeliveryRoad
                                    key={code}
                                    label={governorateLabel(code, locale)}
                                    value={hours}
                                    stops={stops}
                                    locale={locale}
                                    testId={`time-differ-${code}`}
                                    onPick={(h) => saveOne(code, h)}
                                    onRemove={() => saveOne(code, null)}
                                    removeLabel={tFormat(S.remove_closed, locale, { date: governorateLabel(code, locale) })}
                                />
                            ))}
                            {adding ? (
                                <div role="group" aria-label={tx(S.promise_pick_gov, locale)} data-testid="time-differ-pick" className="flex flex-wrap gap-1.5 rounded-xl bg-(--background-soft) p-3">
                                    {free.map((g) => (
                                        <button key={g.code} type="button" data-testid={`time-pick-${g.code}`} onClick={() => addOne(g.code)} className={choiceCls(false)}>
                                            {governorateLabel(g.code, locale)}
                                        </button>
                                    ))}
                                </div>
                            ) : free.length > 0 ? (
                                <button
                                    type="button"
                                    data-testid="time-differ-add"
                                    onClick={() => setAdding(true)}
                                    className="inline-flex min-h-9 items-center gap-1.5 self-start rounded-full border border-dashed border-foreground/25 px-3 text-xs font-semibold text-foreground hover:border-foreground/60"
                                >
                                    <Plus className="size-3.5" aria-hidden="true" />
                                    {tx(S.promise_add_differ, locale)}
                                </button>
                            ) : null}
                        </div>
                    )}
                </div>
                <div className="mx-auto w-full max-w-52 self-center">
                    <DeliveryMap
                        locale={locale}
                        named={special.length <= 2 ? special : []}
                        colourOf={(code) => {
                            const hours = governorateDeliveryHours(now, code);
                            return hours === null ? null : timeColour(hours).fill;
                        }}
                        onPick={(code) => (isSet ? addOne(code) : undefined)}
                    />
                </div>
            </div>
            {isSet && (
                <div className="mt-4 flex items-center justify-between gap-4 rounded-xl bg-(--background-soft) px-4 py-3">
                    <div className="min-w-0">
                        <p className="text-left! text-xs text-muted-foreground">{tx(now?.road_now?.length ? S.shopper_reads_road : S.shopper_reads, locale)}</p>
                        <p data-testid="delivery-time-line" className="text-left! mt-0.5 text-pretty text-sm font-bold text-foreground">{line}</p>
                    </div>
                    <button type="button" data-testid="delivery-time-clear" onClick={() => onChange(withoutDeliveryTimes)} className="min-h-9 shrink-0 rounded-lg px-3 text-xs font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground">
                        {tx(S.promise_clear, locale)}
                    </button>
                </div>
            )}
        </section>
    );
}
