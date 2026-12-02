"use client";

// =====================================================================
// KidsSizesScreen — gift wrap and the age → size charts
// =====================================================================
// Edits config.commerce.gift_wrap and config.commerce.size_charts. The
// storefront and the checkout server read them through `giftWrapPrice` and
// `activeSizeCharts`. A size chart shows nothing to shoppers until the
// merchant ticks that they checked it: the Kids content pack ships a
// starting chart for review, never a hidden default.
// =====================================================================

import { useCallback } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Switch } from "@scheniders/ui/switch";
import {
    GIFT_WRAP_MAX_IQD,
    SIZE_CHART_KINDS,
    type SizeChart,
    type SizeChartKind,
    type StoreGiftWrapConfig,
    type StoreSizeChartsConfig,
} from "@scheniders/shared";
import type { UseStoreBuilderV2Return } from "@/hooks/use-store-builder-v2";
import { cn } from "@/lib/utils";
import { STRINGS, t as tx, tFormat } from "@/lib/editor-i18n";
import { useEditorLocale } from "@/lib/editor-locale-context";
import { ScreenHeader, settingSwitchCls } from "./screen-header";

export interface KidsSizesScreenProps {
    builder: UseStoreBuilderV2Return;
    onClose: () => void;
}

const S = STRINGS.kids_sizes;
const MAX_ROWS = 19;

const cardCls = "rounded-xl border border-(--card-border) bg-(--card-bg) p-3";
const inputCls =
    "text-foreground rounded-lg border border-(--card-border) bg-background px-2.5 py-1.5 text-sm tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30";

function chartOf(cfg: StoreSizeChartsConfig, kind: SizeChartKind): SizeChart {
    return cfg.charts?.find((c) => c.kind === kind) ?? { kind, rows: [] };
}

export function KidsSizesScreen({ builder, onClose }: KidsSizesScreenProps): React.ReactElement {
    const locale = useEditorLocale();
    const wrap: StoreGiftWrapConfig = builder.config.commerce?.gift_wrap ?? {};
    const sizes: StoreSizeChartsConfig = builder.config.commerce?.size_charts ?? {};

    const save = useCallback(
        (patch: { gift_wrap?: StoreGiftWrapConfig; size_charts?: StoreSizeChartsConfig }): void => {
            builder.setConfig(
                (prev) => ({
                    ...prev,
                    commerce: {
                        ...prev.commerce,
                        ...(patch.gift_wrap ? { gift_wrap: { ...prev.commerce?.gift_wrap, ...patch.gift_wrap } } : {}),
                        ...(patch.size_charts ? { size_charts: { ...prev.commerce?.size_charts, ...patch.size_charts } } : {}),
                    },
                }),
                tFormat(STRINGS.history.edit_named, locale, { name: tx(STRINGS.page_tree.setting_kids_sizes, locale) }),
            );
        },
        [builder, locale],
    );

    const setChart = (kind: SizeChartKind, rows: SizeChart["rows"]) => {
        const others = (sizes.charts ?? []).filter((c) => c.kind !== kind);
        save({ size_charts: { charts: [...others, { kind, rows }] } });
    };

    return (
        <div data-testid="kids-sizes-screen" className="flex h-full w-full flex-col bg-background">
            <ScreenHeader setting="kids_sizes" subtitle={tx(S.intro, locale)} onBack={onClose} backTestId="kids-sizes-close" />

            <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-5 *:max-w-3xl">
                <div className={cn(cardCls, "flex flex-col gap-3")}>
                    <label className="flex items-center justify-between gap-3">
                        <span className="text-left! text-sm font-medium text-foreground">{tx(S.wrap, locale)}</span>
                        <Switch
                            className={settingSwitchCls}
                            data-testid="kids-wrap-enabled"
                            checked={wrap.enabled === true}
                            onCheckedChange={(on) => save({ gift_wrap: { enabled: on } })}
                        />
                    </label>
                    <label className={cn("flex items-center justify-between gap-3 transition-opacity", wrap.enabled !== true && "opacity-60")}>
                        <span className="min-w-0 text-left! text-sm text-foreground">
                            {tx(S.wrap_price, locale)}
                            <span className="mt-0.5 block text-xs text-muted-foreground">{tx(S.wrap_hint, locale)}</span>
                        </span>
                        <input
                            type="number"
                            min={0}
                            max={GIFT_WRAP_MAX_IQD}
                            step={250}
                            data-testid="kids-wrap-price"
                            value={wrap.price_iqd ?? 0}
                            onChange={(e) => {
                                const n = Math.round(Number(e.target.value));
                                if (Number.isFinite(n)) save({ gift_wrap: { price_iqd: Math.min(GIFT_WRAP_MAX_IQD, Math.max(0, n)) } });
                            }}
                            className={cn(inputCls, "w-28")}
                        />
                    </label>
                </div>

                <div className="flex flex-col gap-3">
                    <p className="text-left! text-sm font-semibold text-foreground">{tx(S.charts, locale)}</p>
                    <p className="text-left! text-xs text-muted-foreground">{tx(S.charts_hint, locale)}</p>
                    {SIZE_CHART_KINDS.map((kind) => {
                        const chart = chartOf(sizes, kind);
                        return (
                            <div key={kind} data-testid={`kids-chart-${kind}`} className={cn(cardCls, "flex flex-col gap-2")}>
                                <p className="text-left! text-sm font-medium text-foreground">{tx(S[kind], locale)}</p>
                                {chart.rows.map((row, i) => (
                                    <div key={i} className="flex items-center gap-2">
                                        <label className="flex items-center gap-2 text-xs text-muted-foreground">
                                            {tx(S.age, locale)}
                                            <input
                                                type="number"
                                                min={0}
                                                max={18}
                                                value={row.age}
                                                onChange={(e) => {
                                                    const n = Math.round(Number(e.target.value));
                                                    if (!Number.isFinite(n)) return;
                                                    setChart(kind, chart.rows.map((r, j) => (j === i ? { ...r, age: Math.min(18, Math.max(0, n)) } : r)));
                                                }}
                                                className={cn(inputCls, "w-16")}
                                            />
                                        </label>
                                        <label className="flex items-center gap-2 text-xs text-muted-foreground">
                                            {tx(S.size, locale)}
                                            <input
                                                type="text"
                                                dir="ltr"
                                                maxLength={20}
                                                value={row.size}
                                                onChange={(e) => setChart(kind, chart.rows.map((r, j) => (j === i ? { ...r, size: e.target.value } : r)))}
                                                className={cn(inputCls, "w-24")}
                                            />
                                        </label>
                                        <button
                                            type="button"
                                            aria-label={tx(S.remove_row, locale)}
                                            onClick={() => setChart(kind, chart.rows.filter((_, j) => j !== i))}
                                            className="ms-auto grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted"
                                        >
                                            <Trash2 className="size-4" />
                                        </button>
                                    </div>
                                ))}
                                {chart.rows.length < MAX_ROWS && (
                                    <button
                                        type="button"
                                        data-testid={`kids-chart-${kind}-add`}
                                        onClick={() => {
                                            const last = chart.rows[chart.rows.length - 1];
                                            setChart(kind, [...chart.rows, { age: Math.min(18, (last?.age ?? 0) + 1), size: "" }]);
                                        }}
                                        className="inline-flex min-h-9 items-center gap-2 self-start rounded-lg border border-dashed border-(--card-border) px-3 text-sm font-medium text-foreground"
                                    >
                                        <Plus className="size-4" />
                                        {tx(S.add_row, locale)}
                                    </button>
                                )}
                            </div>
                        );
                    })}
                    <label className={cn(cardCls, "flex items-center justify-between gap-3")}>
                        <span className="min-w-0 text-left! text-sm text-foreground">
                            {tx(S.reviewed, locale)}
                            <span className="mt-0.5 block text-xs text-muted-foreground">{tx(S.reviewed_hint, locale)}</span>
                        </span>
                        <Switch
                            className={settingSwitchCls}
                            data-testid="kids-charts-reviewed"
                            checked={sizes.reviewed === true}
                            onCheckedChange={(on) => save({ size_charts: { reviewed: on } })}
                        />
                    </label>
                </div>
            </div>
        </div>
    );
}
