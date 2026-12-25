"use client";

// =====================================================================
// DeliveryTimesScreen — when an order arrives
// =====================================================================
// How long delivery takes (DeliveryTimeCard) and the late roads
// (RoadNoticeCard), for every shop; then, for shops that deliver
// themselves, the days and times a shopper may pick.
//
// Edits config.commerce.delivery_schedule, and whether shoppers may open
// the parcel before they pay (returns_policy.inspect_before_paying). The storefront's delivery
// chips (delivery_when, and the same chips in the checkout form) and the
// checkout server both read it through `parseDeliverySchedule`, which
// drops anything malformed, so this screen says "not live yet" with the
// same rule: nothing is offered to a shopper until one usable time exists.
// =====================================================================

import { useCallback, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Switch } from "@scheniders/ui/switch";
import {
    CONTACT_WEEKDAYS,
    parseDeliverySchedule,
    type ContactWeekday,
    type DeliveryWindow,
    type StoreCommerceConfig,
    type StoreDeliveryScheduleConfig,
} from "@scheniders/shared";
import type { UseStoreBuilderV2Return } from "@/hooks/use-store-builder-v2";
import { cn } from "@/lib/utils";
import { STRINGS, t as tx, tFormat } from "@/lib/editor-i18n";
import { useEditorLocale } from "@/lib/editor-locale-context";
import { DeliveryTimeCard } from "./delivery-time-card";
import { RoadNoticeCard } from "./road-notice-card";
import { ScreenHeader, settingSwitchCls } from "./screen-header";

export interface DeliveryTimesScreenProps {
    builder: UseStoreBuilderV2Return;
    onClose: () => void;
}

const MAX_WINDOWS = 8;
const S = STRINGS.delivery_times;

const cardCls = "rounded-xl border border-(--card-border) bg-(--card-bg) p-3";
const inputCls =
    "text-foreground rounded-lg border border-(--card-border) bg-background px-2.5 py-1.5 text-sm tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30";

function newWindowId(): string {
    const c = globalThis.crypto;
    return c && typeof c.randomUUID === "function" ? c.randomUUID().slice(0, 8) : `w${Date.now().toString(36)}`;
}

export function DeliveryTimesScreen({ builder, onClose }: DeliveryTimesScreenProps): React.ReactElement {
    const locale = useEditorLocale();
    const cfg: StoreDeliveryScheduleConfig = builder.config.commerce?.delivery_schedule ?? {};
    const enabled = cfg.enabled === true;
    const live = parseDeliverySchedule(cfg) !== null;
    const windows: DeliveryWindow[] = cfg.windows ?? [];
    const closed: string[] = cfg.closed_dates ?? [];
    const [pendingDate, setPendingDate] = useState("");

    const update = useCallback(
        (patch: Partial<StoreDeliveryScheduleConfig>): void => {
            builder.setConfig(
                (prev) => ({
                    ...prev,
                    commerce: {
                        ...prev.commerce,
                        delivery_schedule: { ...prev.commerce?.delivery_schedule, ...patch },
                    },
                }),
                tFormat(STRINGS.history.edit_named, locale, { name: tx(STRINGS.page_tree.setting_delivery_times, locale) }),
            );
        },
        [builder, locale],
    );

    const editCommerce = (edit: (commerce: StoreCommerceConfig) => StoreCommerceConfig, name: string): void =>
        builder.setConfig(
            (prev) => ({ ...prev, commerce: edit(prev.commerce ?? {}) }),
            tFormat(STRINGS.history.edit_named, locale, { name }),
        );

    const setDoorCheck = (on: boolean): void =>
        builder.setConfig(
            (prev) => ({
                ...prev,
                commerce: { ...prev.commerce, returns_policy: { ...prev.commerce?.returns_policy, inspect_before_paying: on } },
            }),
            tFormat(STRINGS.history.edit_named, locale, { name: tx(S.door_check, locale) }),
        );

    const setWindow = (i: number, patch: Partial<DeliveryWindow>) =>
        update({ windows: windows.map((w, j) => (j === i ? { ...w, ...patch } : w)) });
    const toggleDay = (i: number, day: ContactWeekday) => {
        const w = windows[i];
        if (!w) return;
        const days = w.days.includes(day) ? w.days.filter((d) => d !== day) : [...w.days, day];
        // Kept in week order, so the stored setting reads the way it shows.
        setWindow(i, { days: CONTACT_WEEKDAYS.filter((d) => days.includes(d)) });
    };
    const addWindow = () =>
        update({
            windows: [...windows, { id: newWindowId(), days: [...CONTACT_WEEKDAYS], from: "17:00", to: "20:00" }],
        });
    const addClosed = () => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(pendingDate) || closed.includes(pendingDate)) return;
        update({ closed_dates: [...closed, pendingDate].sort() });
        setPendingDate("");
    };

    return (
        <div data-testid="delivery-times-screen" className="flex h-full w-full flex-col bg-background">
            <ScreenHeader
                setting="delivery_times"
                subtitle={tx(S.subtitle, locale)}
                onBack={onClose}
                backTestId="delivery-times-close"
            />

            <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-5 *:max-w-3xl">
                <DeliveryTimeCard
                    commerce={builder.config.commerce}
                    onChange={(edit) => editCommerce(edit, tx(S.promise_title, locale))}
                />
                <RoadNoticeCard
                    commerce={builder.config.commerce}
                    onChange={(road_notices) => editCommerce((c) => ({ ...c, road_notices }), tx(STRINGS.road_notice.title, locale))}
                />

                <label className={cn(cardCls, "flex items-center justify-between gap-3")}>
                    <span className="min-w-0 text-left! text-sm font-medium text-foreground">
                        {tx(S.enable, locale)}
                        <span className="mt-0.5 block text-xs font-normal text-muted-foreground">{tx(S.intro, locale)}</span>
                    </span>
                    <Switch
                        className={settingSwitchCls}
                        data-testid="delivery-times-enabled"
                        checked={enabled}
                        onCheckedChange={(on) => update({ enabled: on })}
                    />
                </label>

                <div className={cn("flex flex-col gap-3 transition-opacity", !enabled && "opacity-60")}>
                    <p className="text-left! text-sm font-semibold text-foreground">{tx(S.windows, locale)}</p>
                    {windows.map((w, i) => (
                        <div key={w.id} data-testid="delivery-window" className={cn(cardCls, "flex flex-col gap-3")}>
                            <div className="flex flex-wrap gap-1.5" role="group" aria-label={tx(S.windows, locale)}>
                                {CONTACT_WEEKDAYS.map((d) => {
                                    const on = w.days.includes(d);
                                    return (
                                        <button
                                            key={d}
                                            type="button"
                                            aria-pressed={on}
                                            data-testid={`delivery-day-${d}`}
                                            onClick={() => toggleDay(i, d)}
                                            className={cn(
                                                "min-h-9 rounded-full border px-3 text-xs font-semibold transition-colors",
                                                on
                                                    ? "border-foreground bg-foreground text-background"
                                                    : "border-(--card-border) bg-background text-foreground",
                                            )}
                                        >
                                            {tx(S[d], locale)}
                                        </button>
                                    );
                                })}
                            </div>
                            <div className="flex flex-wrap items-center gap-3">
                                <label className="flex items-center gap-2 text-sm text-foreground">
                                    {tx(S.from, locale)}
                                    <input
                                        type="time"
                                        step={1800}
                                        value={w.from}
                                        data-testid="delivery-window-from"
                                        onChange={(e) => setWindow(i, { from: e.target.value })}
                                        className={inputCls}
                                    />
                                </label>
                                <label className="flex items-center gap-2 text-sm text-foreground">
                                    {tx(S.to, locale)}
                                    <input
                                        type="time"
                                        step={1800}
                                        value={w.to}
                                        data-testid="delivery-window-to"
                                        onChange={(e) => setWindow(i, { to: e.target.value })}
                                        className={inputCls}
                                    />
                                </label>
                                <button
                                    type="button"
                                    aria-label={tx(S.remove_window, locale)}
                                    onClick={() => update({ windows: windows.filter((_, j) => j !== i) })}
                                    className="ms-auto grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted"
                                >
                                    <Trash2 className="size-4" />
                                </button>
                            </div>
                        </div>
                    ))}
                    {windows.length < MAX_WINDOWS && (
                        <button
                            type="button"
                            data-testid="delivery-window-add"
                            onClick={addWindow}
                            className="inline-flex min-h-10 items-center gap-2 self-start rounded-lg border border-dashed border-(--card-border) px-3 text-sm font-medium text-foreground"
                        >
                            <Plus className="size-4" />
                            {tx(S.add_window, locale)}
                        </button>
                    )}
                </div>

                <div className={cn(cardCls, "flex flex-col gap-2 transition-opacity", !enabled && "opacity-60")}>
                    <div className="flex items-center justify-between gap-3">
                        <span className="text-left! text-sm text-foreground">{tx(S.cutoff, locale)}</span>
                        <div className="flex items-center gap-2">
                            {cfg.same_day_cutoff && (
                                <input
                                    type="time"
                                    step={1800}
                                    value={cfg.same_day_cutoff}
                                    data-testid="delivery-cutoff"
                                    onChange={(e) => update({ same_day_cutoff: e.target.value || undefined })}
                                    className={inputCls}
                                />
                            )}
                            <Switch
                                className={settingSwitchCls}
                                data-testid="delivery-cutoff-enabled"
                                checked={!!cfg.same_day_cutoff}
                                onCheckedChange={(on) => update({ same_day_cutoff: on ? "14:00" : undefined })}
                            />
                        </div>
                    </div>
                    <p className="text-left! text-xs text-muted-foreground">{tx(S.cutoff_hint, locale)}</p>
                </div>

                <label className={cn(cardCls, "flex items-center justify-between gap-3 transition-opacity", !enabled && "opacity-60")}>
                    <span className="min-w-0 text-left! text-sm text-foreground">
                        {tx(S.days_ahead, locale)}
                        <span className="mt-0.5 block text-xs text-muted-foreground">{tx(S.days_ahead_hint, locale)}</span>
                    </span>
                    <input
                        type="number"
                        min={1}
                        max={14}
                        data-testid="delivery-days-ahead"
                        value={cfg.days_ahead ?? 3}
                        onChange={(e) => {
                            const n = Math.round(Number(e.target.value));
                            if (Number.isFinite(n)) update({ days_ahead: Math.min(14, Math.max(1, n)) });
                        }}
                        className={cn(inputCls, "w-20")}
                    />
                </label>

                <div className={cn(cardCls, "flex flex-col gap-2 transition-opacity", !enabled && "opacity-60")}>
                    <span className="text-left! text-sm text-foreground">{tx(S.closed, locale)}</span>
                    <p className="text-left! text-xs text-muted-foreground">{tx(S.closed_hint, locale)}</p>
                    <div className="flex flex-wrap items-center gap-2">
                        <input
                            type="date"
                            value={pendingDate}
                            data-testid="delivery-closed-date"
                            onChange={(e) => setPendingDate(e.target.value)}
                            className={inputCls}
                        />
                        <button
                            type="button"
                            data-testid="delivery-closed-add"
                            onClick={addClosed}
                            disabled={!pendingDate}
                            className="min-h-9 rounded-lg border border-(--card-border) px-3 text-sm font-medium text-foreground disabled:opacity-50"
                        >
                            {tx(S.add_closed, locale)}
                        </button>
                    </div>
                    {closed.length > 0 && (
                        <ul className="flex flex-wrap gap-1.5">
                            {closed.map((d) => (
                                <li key={d}>
                                    <button
                                        type="button"
                                        aria-label={tFormat(S.remove_closed, locale, { date: d })}
                                        onClick={() => update({ closed_dates: closed.filter((x) => x !== d) })}
                                        className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-muted px-3 text-xs font-medium tabular-nums text-foreground"
                                    >
                                        {d}
                                        <Trash2 className="size-3" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>

                <label className={cn(cardCls, "flex items-center justify-between gap-3")}>
                    <span className="min-w-0 text-left! text-sm font-medium text-foreground">
                        {tx(S.door_check, locale)}
                        <span className="mt-0.5 block text-xs font-normal text-muted-foreground">{tx(S.door_check_hint, locale)}</span>
                    </span>
                    <Switch
                        className={settingSwitchCls}
                        data-testid="door-check-enabled"
                        checked={builder.config.commerce?.returns_policy?.inspect_before_paying === true}
                        onCheckedChange={setDoorCheck}
                    />
                </label>

                {enabled && !live && (
                    <p role="status" data-testid="delivery-times-incomplete" className="text-xs text-amber-700">
                        {tx(S.incomplete, locale)}
                    </p>
                )}
            </div>
        </div>
    );
}
