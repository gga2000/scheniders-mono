"use client";

// =====================================================================
// BookingScreen — opening hours and the booking rules (T10)
// =====================================================================
// Edits config.commerce.booking. The storefront's free times and the
// booking endpoint read it through `bookingSettings` (@scheniders/shared):
// until one day is open, no time is offered anywhere. Times are Baghdad
// wall time. Staff and the bookings themselves live on the Bookings page,
// not in the store's look.
// =====================================================================

import { useCallback } from "react";
import { Switch } from "@scheniders/ui/switch";
import {
    BOOKING_DEFAULTS,
    BOOKING_LIMITS,
    BOOKING_STEPS,
    bookingSettings,
    type BookingWeekday,
    type StoreBookingConfig,
    type WeekHours,
} from "@scheniders/shared";
import type { UseStoreBuilderV2Return } from "@/hooks/use-store-builder-v2";
import { cn } from "@/lib/utils";
import { STRINGS, t as tx, tFormat } from "@/lib/editor-i18n";
import { useEditorLocale } from "@/lib/editor-locale-context";
import { ScreenHeader, settingSwitchCls } from "./screen-header";

export interface BookingScreenProps {
    builder: UseStoreBuilderV2Return;
    onClose: () => void;
}

const S = STRINGS.booking_settings;
const DAY = STRINGS.delivery_times;
/** The Iraqi week, Saturday first. */
const WEEK: BookingWeekday[] = ["sat", "sun", "mon", "tue", "wed", "thu", "fri"];
const NOTICE_CHOICES = [0, 30, 60, 120, 180, 360, 720, 1440];
const CANCEL_CHOICES = [0, 60, 120, 180, 360, 720, 1440, 2880];

const cardCls = "rounded-xl border border-(--card-border) bg-(--card-bg) p-3";
const inputCls =
    "text-foreground rounded-lg border border-(--card-border) bg-background px-2.5 py-1.5 text-sm tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30";

/** Saturday to Thursday 10:00 to 20:00, Friday off: the common Iraqi week. */
export const USUAL_WEEK: WeekHours = {
    sat: { open: "10:00", close: "20:00" },
    sun: { open: "10:00", close: "20:00" },
    mon: { open: "10:00", close: "20:00" },
    tue: { open: "10:00", close: "20:00" },
    wed: { open: "10:00", close: "20:00" },
    thu: { open: "10:00", close: "20:00" },
    fri: null,
};

function clampInt(value: string, min: number, max: number): number | null {
    const n = Math.round(Number(value));
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null;
}

export function BookingScreen({ builder, onClose }: BookingScreenProps): React.ReactElement {
    const locale = useEditorLocale();
    const cfg: StoreBookingConfig = builder.config.commerce?.booking ?? {};
    const hours: WeekHours = cfg.hours ?? {};
    const live = bookingSettings(cfg) !== null;

    const update = useCallback(
        (patch: Partial<StoreBookingConfig>): void => {
            builder.setConfig(
                (prev) => ({
                    ...prev,
                    commerce: { ...prev.commerce, booking: { ...prev.commerce?.booking, ...patch } },
                }),
                tFormat(STRINGS.history.edit_named, locale, { name: tx(STRINGS.page_tree.setting_booking, locale) }),
            );
        },
        [builder, locale],
    );

    const setDay = (day: BookingWeekday, value: { open: string; close: string } | null) => update({ hours: { ...hours, [day]: value } });
    const minutesLabel = (n: number) =>
        n === 0 ? tx(S.none, locale) : n % 60 === 0 ? tFormat(S.n_hours, locale, { n: String(n / 60) }) : tFormat(S.n_minutes, locale, { n: String(n) });

    return (
        <div data-testid="booking-screen" className="flex h-full w-full flex-col bg-background">
            <ScreenHeader setting="booking" subtitle={tx(S.intro, locale)} onBack={onClose} backTestId="booking-close" />

            <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-5 *:max-w-3xl">
                {!live && (
                    <p role="status" data-testid="booking-not-live" className="text-left! text-xs text-amber-700">
                        {tx(S.not_live, locale)}
                    </p>
                )}

                <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-3">
                        <p className="text-left! text-sm font-semibold text-foreground">{tx(S.hours, locale)}</p>
                        <button
                            type="button"
                            data-testid="booking-usual-week"
                            onClick={() => update({ hours: { ...USUAL_WEEK } })}
                            className="min-h-9 rounded-full border border-(--card-border) px-3 text-xs font-semibold text-foreground hover:bg-muted"
                        >
                            {tx(S.usual_week, locale)}
                        </button>
                    </div>
                    <p className="text-left! text-xs text-muted-foreground">{tx(S.hours_hint, locale)}</p>
                    <div className={cn(cardCls, "flex flex-col divide-y divide-(--card-border) p-0")}>
                        {WEEK.map((day) => {
                            const h = hours[day] ?? null;
                            return (
                                <div key={day} data-testid={`booking-day-${day}`} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                                    <label className="flex w-36 items-center gap-2.5">
                                        <Switch
                                            className={settingSwitchCls}
                                            data-testid={`booking-open-${day}`}
                                            checked={h !== null}
                                            onCheckedChange={(on) => setDay(day, on ? { open: "10:00", close: "20:00" } : null)}
                                        />
                                        <span className="text-sm font-medium text-foreground">{tx(DAY[day], locale)}</span>
                                    </label>
                                    {h ? (
                                        <div className="flex flex-wrap items-center gap-2 text-sm text-foreground">
                                            <input
                                                type="time"
                                                step={900}
                                                value={h.open}
                                                aria-label={tFormat(S.opens, locale, { day: tx(DAY[day], locale) })}
                                                data-testid={`booking-from-${day}`}
                                                onChange={(e) => setDay(day, { ...h, open: e.target.value })}
                                                className={inputCls}
                                            />
                                            <span aria-hidden>-</span>
                                            <input
                                                type="time"
                                                step={900}
                                                value={h.close}
                                                aria-label={tFormat(S.closes, locale, { day: tx(DAY[day], locale) })}
                                                data-testid={`booking-to-${day}`}
                                                onChange={(e) => setDay(day, { ...h, close: e.target.value })}
                                                className={inputCls}
                                            />
                                        </div>
                                    ) : (
                                        <span className="text-sm text-muted-foreground">{tx(S.closed, locale)}</span>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>

                <div className={cn(cardCls, "flex flex-col gap-4")}>
                    <div className="flex items-center justify-between gap-3">
                        <span className="min-w-0 text-left! text-sm text-foreground">
                            {tx(S.step, locale)}
                            <span className="mt-0.5 block text-xs text-muted-foreground">{tx(S.step_hint, locale)}</span>
                        </span>
                        <div className="flex gap-1.5" role="group" aria-label={tx(S.step, locale)}>
                            {BOOKING_STEPS.map((n) => {
                                const on = (cfg.step_minutes ?? BOOKING_DEFAULTS.step_minutes) === n;
                                return (
                                    <button
                                        key={n}
                                        type="button"
                                        aria-pressed={on}
                                        data-testid={`booking-step-${n}`}
                                        onClick={() => update({ step_minutes: n })}
                                        className={cn(
                                            "min-h-9 rounded-full border px-3 text-xs font-semibold tabular-nums",
                                            on ? "border-foreground bg-foreground text-background" : "border-(--card-border) bg-background text-foreground",
                                        )}
                                    >
                                        {tFormat(S.n_minutes, locale, { n: String(n) })}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                    <label className="flex items-center justify-between gap-3">
                        <span className="min-w-0 text-left! text-sm text-foreground">
                            {tx(S.buffer, locale)}
                            <span className="mt-0.5 block text-xs text-muted-foreground">{tx(S.buffer_hint, locale)}</span>
                        </span>
                        <input
                            type="number"
                            min={0}
                            max={BOOKING_LIMITS.buffer_minutes}
                            step={5}
                            data-testid="booking-buffer"
                            value={cfg.buffer_minutes ?? BOOKING_DEFAULTS.buffer_minutes}
                            onChange={(e) => {
                                const n = clampInt(e.target.value, 0, BOOKING_LIMITS.buffer_minutes);
                                if (n !== null) update({ buffer_minutes: n });
                            }}
                            className={cn(inputCls, "w-24")}
                        />
                    </label>
                    <label className="flex items-center justify-between gap-3">
                        <span className="min-w-0 text-left! text-sm text-foreground">
                            {tx(S.horizon, locale)}
                            <span className="mt-0.5 block text-xs text-muted-foreground">{tx(S.horizon_hint, locale)}</span>
                        </span>
                        <input
                            type="number"
                            min={1}
                            max={BOOKING_LIMITS.horizon_days}
                            data-testid="booking-horizon"
                            value={cfg.horizon_days ?? BOOKING_DEFAULTS.horizon_days}
                            onChange={(e) => {
                                const n = clampInt(e.target.value, 1, BOOKING_LIMITS.horizon_days);
                                if (n !== null) update({ horizon_days: n });
                            }}
                            className={cn(inputCls, "w-24")}
                        />
                    </label>
                    <label className="flex items-center justify-between gap-3">
                        <span className="min-w-0 text-left! text-sm text-foreground">
                            {tx(S.notice, locale)}
                            <span className="mt-0.5 block text-xs text-muted-foreground">{tx(S.notice_hint, locale)}</span>
                        </span>
                        <select
                            data-testid="booking-notice"
                            value={cfg.min_notice_minutes ?? BOOKING_DEFAULTS.min_notice_minutes}
                            onChange={(e) => update({ min_notice_minutes: Number(e.target.value) })}
                            className={inputCls}
                        >
                            {NOTICE_CHOICES.map((n) => (
                                <option key={n} value={n}>
                                    {minutesLabel(n)}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label className="flex items-center justify-between gap-3">
                        <span className="min-w-0 text-left! text-sm text-foreground">
                            {tx(S.cancel, locale)}
                            <span className="mt-0.5 block text-xs text-muted-foreground">{tx(S.cancel_hint, locale)}</span>
                        </span>
                        <select
                            data-testid="booking-cancel"
                            value={cfg.cancel_notice_minutes ?? BOOKING_DEFAULTS.cancel_notice_minutes}
                            onChange={(e) => update({ cancel_notice_minutes: Number(e.target.value) })}
                            className={inputCls}
                        >
                            {CANCEL_CHOICES.map((n) => (
                                <option key={n} value={n}>
                                    {minutesLabel(n)}
                                </option>
                            ))}
                        </select>
                    </label>
                </div>

                <p className="text-left! text-xs text-muted-foreground">{tx(S.staff_where, locale)}</p>
            </div>
        </div>
    );
}
