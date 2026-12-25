"use client";

// =====================================================================
// RoadNoticeCard — tell shoppers a road is late, until a day
// =====================================================================
// Edits config.commerce.road_notices. A notice names its governorates, the
// reason, the days it adds and its last day; the store shows it to shoppers
// there, moves their delivery time and drops it after that day by itself
// (@scheniders/shared/road-notice, which also decides the state shown here).
// =====================================================================

import { useState } from "react";
import { ChevronDown, CloudRain, Construction, Footprints, Plus, Trash2, Truck, type LucideIcon } from "lucide-react";
import { Switch } from "@scheniders/ui/switch";
import { IRAQ_GOVERNORATES, resolveI18n, type StoreCommerceConfig, type StoreRoadNotice } from "@scheniders/shared";
import { baghdadDate } from "@scheniders/shared/booking";
import { governorateLabel } from "@scheniders/shared/governorates";
import { MAX_ROAD_NOTICES, ROAD_NOTICE_TEXT, activeRoadNotices, roadNoticeState, type RoadNoticeState } from "@scheniders/shared/road-notice";
import { deliveryTimeWords } from "@scheniders/shared/service-promises";
import { RoadNoticeFace, arrivalShift } from "@scheniders/sections/helpers/road-notice";
import { cn } from "@/lib/utils";
import { STRINGS, t as tx, tFormat } from "@/lib/editor-i18n";
import { useEditorLocale } from "@/lib/editor-locale-context";
import { settingSwitchCls } from "./screen-header";
import { DeliveryMap } from "./delivery-map";
import { choiceCls } from "./delivery-time-card";
import { RoadNoticeDays, shortDate } from "./road-notice-days";

const S = STRINGS.road_notice;
const DELAYS = [1, 2, 3, 4, 5, 7];
const REASONS: { text: Record<"en" | "ar" | "ku", string>; icon: LucideIcon }[] = [
    { text: S.reason_visit, icon: Footprints },
    { text: S.reason_rain, icon: CloudRain },
    { text: S.reason_closed, icon: Construction },
];
/** The late road on the map, in the notice's own amber. */
const LATE = "#fbbf24";

const STATE_CLS: Record<RoadNoticeState, string> = {
    live: "bg-emerald-100 text-emerald-900",
    scheduled: "bg-sky-100 text-sky-900",
    incomplete: "bg-amber-100 text-amber-950",
    ended: "bg-muted text-muted-foreground",
    off: "bg-muted text-muted-foreground",
};

export interface RoadNoticeCardProps {
    commerce: StoreCommerceConfig | undefined;
    onChange: (notices: StoreRoadNotice[]) => void;
}

export function RoadNoticeCard({ commerce, onChange }: RoadNoticeCardProps): React.ReactElement {
    const locale = useEditorLocale();
    const now = new Date();
    const today = baghdadDate(now.getTime());
    const notices = commerce?.road_notices ?? [];
    const [openId, setOpenId] = useState<string | null>(null);

    const set = (id: string, patch: Partial<StoreRoadNotice>): void =>
        onChange(notices.map((n) => (n.id === id ? { ...n, ...patch } : n)));
    const add = (): void => {
        const id = globalThis.crypto.randomUUID().slice(0, 8);
        onChange([...notices, { id, enabled: true, governorates: [], delay_days: 2, until: baghdadDate(now.getTime() + 3 * 86_400_000) }]);
        setOpenId(id);
    };
    const names = (codes: readonly string[]): string => codes.map((c) => governorateLabel(c, locale)).join(locale === "en" ? ", " : "، ");

    return (
        <section data-testid="road-notice-card" className="flex flex-col gap-4 rounded-xl border border-(--card-border) bg-(--card-bg) p-5">
            <div>
                <h3 className="text-left! text-lg font-bold text-foreground">{tx(S.title, locale)}</h3>
                <p className="text-left! mt-0.5 text-pretty text-xs text-muted-foreground">{tx(S.hint, locale)}</p>
            </div>
            {notices.map((n) => {
                const state = roadNoticeState(n, now);
                const open = openId === n.id;
                const text = n.text_i18n?.[locale] ?? "";
                const ReasonIcon = REASONS.find((r) => text === tx(r.text, locale))?.icon ?? Truck;
                const days = deliveryTimeWords(n.delay_days * 24, locale);
                const toggle = (code: string): void =>
                    set(n.id, { governorates: n.governorates.includes(code) ? n.governorates.filter((c) => c !== code) : [...n.governorates, code] });
                // What a shopper there will read, with the notice taken as running.
                const [shown] = activeRoadNotices([{ ...n, enabled: true, from: undefined, until: n.until && n.until > today ? n.until : today }], now);
                const first = shown?.governorates[0];
                return (
                    <div key={n.id} data-testid="road-notice" data-state={state} className="overflow-hidden rounded-xl border border-(--card-border)">
                        <div className="flex items-center gap-3 p-3">
                            <button
                                type="button"
                                aria-expanded={open}
                                data-testid="road-notice-open"
                                onClick={() => setOpenId(open ? null : n.id)}
                                className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                            >
                                <span className={cn("grid size-10 shrink-0 place-items-center rounded-full", state === "live" ? "bg-amber-300 text-amber-950" : "bg-foreground/10 text-foreground/70")}>
                                    <ReasonIcon className="size-5" aria-hidden="true" />
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm font-bold text-foreground">
                                        {n.governorates.length > 0 ? names(n.governorates) : tx(S.pick_first, locale)}
                                    </span>
                                    {n.until && (
                                        <span className="block truncate text-xs text-muted-foreground">{tFormat(S.summary, locale, { days, date: shortDate(n.until) })}</span>
                                    )}
                                </span>
                                <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground", open && "rotate-180")} aria-hidden="true" />
                            </button>
                            <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold", STATE_CLS[state])}>{tx(S[`state_${state}`], locale)}</span>
                            <Switch
                                className={settingSwitchCls}
                                aria-label={tx(S.title, locale)}
                                data-testid="road-notice-enabled"
                                checked={n.enabled !== false}
                                onCheckedChange={(on) => set(n.id, { enabled: on })}
                            />
                        </div>
                        {open && (
                            <div className="flex flex-col gap-5 border-t border-(--card-border) p-4">
                                <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_12rem]">
                                    <div className="flex min-w-0 flex-col gap-5">
                                        <div role="group" aria-label={tx(S.where, locale)} className="flex flex-col gap-2">
                                            <span className="text-left! text-sm font-semibold text-foreground">{tx(S.where, locale)}</span>
                                            <div className="flex flex-wrap gap-1.5">
                                                {IRAQ_GOVERNORATES.map((g) => (
                                                    <button key={g.code} type="button" aria-pressed={n.governorates.includes(g.code)} data-testid={`road-gov-${g.code}`} onClick={() => toggle(g.code)} className={choiceCls(n.governorates.includes(g.code))}>
                                                        {governorateLabel(g.code, locale)}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                        <div role="group" aria-label={tx(S.delay, locale)} className="flex flex-col gap-2">
                                            <span className="text-left! text-sm font-semibold text-foreground">{tx(S.delay, locale)}</span>
                                            <div className="flex flex-wrap gap-1.5">
                                                {DELAYS.map((d) => (
                                                    <button key={d} type="button" aria-pressed={n.delay_days === d} data-testid={`road-delay-${d}`} onClick={() => set(n.id, { delay_days: d })} className={choiceCls(n.delay_days === d)}>
                                                        {deliveryTimeWords(d * 24, locale)}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="mx-auto w-full max-w-48 self-center">
                                        <DeliveryMap
                                            locale={locale}
                                            named={n.governorates.length <= 2 ? n.governorates : []}
                                            colourOf={(code) => (n.governorates.includes(code) ? LATE : null)}
                                            onPick={toggle}
                                        />
                                    </div>
                                </div>
                                <RoadNoticeDays from={n.from} until={n.until} now={now} locale={locale} onChange={(patch) => set(n.id, patch)} />
                                <div className="flex flex-col gap-2">
                                    <label className="flex flex-col gap-2">
                                        <span className="text-left! text-sm font-semibold text-foreground">{tx(S.reason, locale)}</span>
                                        <input
                                            dir="auto"
                                            maxLength={120}
                                            data-testid="road-text"
                                            value={text}
                                            placeholder={resolveI18n(ROAD_NOTICE_TEXT, locale)}
                                            onChange={(e) => set(n.id, { text_i18n: { ...n.text_i18n, [locale]: e.target.value } })}
                                            className="h-11 w-full rounded-lg border border-(--card-border) bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
                                        />
                                    </label>
                                    <div className="flex flex-wrap gap-1.5">
                                        {REASONS.map(({ text: reason, icon: Icon }) => (
                                            <button
                                                key={reason.en}
                                                type="button"
                                                aria-pressed={text === tx(reason, locale)}
                                                onClick={() => set(n.id, { text_i18n: { ...reason } })}
                                                className={cn(choiceCls(text === tx(reason, locale)), "inline-flex items-center gap-1.5")}
                                            >
                                                <Icon className="size-3.5" aria-hidden="true" />
                                                {tx(reason, locale)}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <div className="flex items-end justify-between gap-4 rounded-xl bg-(--background-soft) p-4">
                                    <div className="min-w-0 flex-1">
                                        {shown && first && (
                                            <>
                                                <p className="text-left! mb-2 text-xs text-muted-foreground">{tx(STRINGS.delivery_times.shopper_reads, locale)}</p>
                                                <div data-testid="road-preview" className="max-w-sm">
                                                    <RoadNoticeFace
                                                        where={governorateLabel(first, locale)}
                                                        text={resolveI18n(shown.text_i18n, locale)}
                                                        note={tFormat(S.later, locale, { days })}
                                                        shift={arrivalShift({ ...commerce, road_now: [shown] }, first, now, locale)}
                                                        locale={locale}
                                                        icon={<Truck className="size-5" aria-hidden="true" />}
                                                        className="rounded-xl"
                                                    />
                                                </div>
                                            </>
                                        )}
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => onChange(notices.filter((x) => x.id !== n.id))}
                                        className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
                                    >
                                        <Trash2 className="size-4" aria-hidden="true" />
                                        {tx(S.remove, locale)}
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                );
            })}
            {notices.length < MAX_ROAD_NOTICES && (
                <button
                    type="button"
                    data-testid="road-notice-add"
                    onClick={add}
                    className="inline-flex min-h-10 items-center gap-2 self-start rounded-full border border-dashed border-foreground/25 px-4 text-sm font-semibold text-foreground hover:border-foreground/60"
                >
                    <Plus className="size-4" aria-hidden="true" />
                    {tx(S.add, locale)}
                </button>
            )}
        </section>
    );
}
