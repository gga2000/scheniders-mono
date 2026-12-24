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
import { ChevronDown, Plus, Trash2, Truck } from "lucide-react";
import { Switch } from "@scheniders/ui/switch";
import { IRAQ_GOVERNORATES, resolveI18n, type StoreCommerceConfig, type StoreRoadNotice } from "@scheniders/shared";
import { baghdadDate } from "@scheniders/shared/booking";
import { governorateLabel } from "@scheniders/shared/governorates";
import { MAX_ROAD_NOTICES, ROAD_NOTICE_TEXT, activeRoadNotices, roadNoticeState, type RoadNoticeState } from "@scheniders/shared/road-notice";
import { deliveryTimeWords } from "@scheniders/shared/service-promises";
import { arrivalShift } from "@scheniders/sections/helpers/road-notice";
import { cn } from "@/lib/utils";
import { STRINGS, t as tx, tFormat } from "@/lib/editor-i18n";
import { useEditorLocale } from "@/lib/editor-locale-context";
import { settingSwitchCls } from "./screen-header";
import { choiceCls, selectCls } from "./delivery-time-card";

const S = STRINGS.road_notice;
const DELAYS = [1, 2, 3, 4, 5, 7];
const REASONS = [S.reason_visit, S.reason_rain, S.reason_closed] as const;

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
        <section data-testid="road-notice-card" className="flex flex-col gap-3 rounded-xl border border-(--card-border) bg-(--card-bg) p-4">
            <div>
                <h3 className="text-left! text-base font-bold text-foreground">{tx(S.title, locale)}</h3>
                <p className="text-left! mt-0.5 text-xs text-muted-foreground">{tx(S.hint, locale)}</p>
            </div>
            {notices.map((n) => {
                const state = roadNoticeState(n, now);
                const open = openId === n.id;
                const text = n.text_i18n?.[locale] ?? "";
                // What a shopper there will read, with the notice taken as running.
                const [shown] = activeRoadNotices([{ ...n, enabled: true, from: undefined, until: n.until && n.until > today ? n.until : today }], now);
                const first = shown?.governorates[0];
                return (
                    <div key={n.id} data-testid="road-notice" data-state={state} className="rounded-xl border border-(--card-border)">
                        <div className="flex items-center gap-3 p-3">
                            <button
                                type="button"
                                aria-expanded={open}
                                data-testid="road-notice-open"
                                onClick={() => setOpenId(open ? null : n.id)}
                                className="flex min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                            >
                                <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground", open && "rotate-180")} aria-hidden="true" />
                                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
                                    {n.governorates.length > 0 ? names(n.governorates) : tx(S.pick_first, locale)}
                                </span>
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
                            <div className="flex flex-col gap-4 border-t border-(--card-border) p-3">
                                <div role="group" aria-label={tx(S.where, locale)} className="flex flex-col gap-2">
                                    <span className="text-left! text-sm font-medium text-foreground">{tx(S.where, locale)}</span>
                                    <div className="flex flex-wrap gap-1.5">
                                        {IRAQ_GOVERNORATES.map((g) => {
                                            const on = n.governorates.includes(g.code);
                                            return (
                                                <button
                                                    key={g.code}
                                                    type="button"
                                                    aria-pressed={on}
                                                    data-testid={`road-gov-${g.code}`}
                                                    onClick={() => set(n.id, { governorates: on ? n.governorates.filter((c) => c !== g.code) : [...n.governorates, g.code] })}
                                                    className={choiceCls(on)}
                                                >
                                                    {governorateLabel(g.code, locale)}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                                <label className="flex flex-col gap-2">
                                    <span className="text-left! text-sm font-medium text-foreground">{tx(S.reason, locale)}</span>
                                    <input
                                        dir="auto"
                                        maxLength={120}
                                        data-testid="road-text"
                                        value={text}
                                        placeholder={resolveI18n(ROAD_NOTICE_TEXT, locale)}
                                        onChange={(e) => set(n.id, { text_i18n: { ...n.text_i18n, [locale]: e.target.value } })}
                                        className="h-10 w-full rounded-lg border border-(--card-border) bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
                                    />
                                </label>
                                <div className="-mt-2 flex flex-wrap gap-1.5">
                                    {REASONS.map((r) => (
                                        <button key={r.en} type="button" onClick={() => set(n.id, { text_i18n: { ...r } })} className={choiceCls(text === tx(r, locale))}>
                                            {tx(r, locale)}
                                        </button>
                                    ))}
                                </div>
                                <div role="group" aria-label={tx(S.delay, locale)} className="flex flex-col gap-2">
                                    <span className="text-left! text-sm font-medium text-foreground">{tx(S.delay, locale)}</span>
                                    <div className="flex flex-wrap gap-1.5">
                                        {DELAYS.map((d) => (
                                            <button key={d} type="button" aria-pressed={n.delay_days === d} data-testid={`road-delay-${d}`} onClick={() => set(n.id, { delay_days: d })} className={choiceCls(n.delay_days === d)}>
                                                {deliveryTimeWords(d * 24, locale)}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <div className="flex flex-wrap items-end gap-4">
                                    <label className="flex flex-col gap-2 text-sm font-medium text-foreground">
                                        {tx(S.from, locale)}
                                        <input type="date" data-testid="road-from" value={n.from ?? today} max={n.until} onChange={(e) => set(n.id, { from: e.target.value || undefined })} className={selectCls} />
                                    </label>
                                    <label className="flex flex-col gap-2 text-sm font-medium text-foreground">
                                        {tx(S.until, locale)}
                                        <input type="date" data-testid="road-until" value={n.until ?? ""} min={n.from ?? today} onChange={(e) => set(n.id, { until: e.target.value || undefined })} className={selectCls} />
                                    </label>
                                    <button
                                        type="button"
                                        aria-label={tx(S.remove, locale)}
                                        onClick={() => onChange(notices.filter((x) => x.id !== n.id))}
                                        className="ms-auto grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted"
                                    >
                                        <Trash2 className="size-4" />
                                    </button>
                                </div>
                                {shown && first && (
                                    <div>
                                        <p className="text-left! mb-1.5 text-xs text-muted-foreground">{tx(STRINGS.delivery_times.shopper_reads, locale)}</p>
                                        <div data-testid="road-preview" className={cn("flex items-start gap-2.5 rounded-xl bg-amber-100 px-4 py-3 text-amber-950", locale !== "en" && "flex-row-reverse")}>
                                            <Truck className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
                                            <div className={cn("min-w-0 flex-1 text-sm", locale === "en" ? "text-left" : "text-right")}>
                                                <p className="font-bold">{governorateLabel(first, locale)}: {resolveI18n(shown.text_i18n, locale)}</p>
                                                <p className="text-[13px]">
                                                    {arrivalShift({ ...commerce, road_now: [shown] }, first, now, locale) ??
                                                        tFormat(S.later, locale, { days: deliveryTimeWords(n.delay_days * 24, locale) })}
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                )}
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
                    className="inline-flex min-h-10 items-center gap-2 self-start rounded-lg border border-dashed border-(--card-border) px-3 text-sm font-medium text-foreground"
                >
                    <Plus className="size-4" />
                    {tx(S.add, locale)}
                </button>
            )}
        </section>
    );
}
