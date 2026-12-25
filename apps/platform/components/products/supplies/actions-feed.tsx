"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Clock, PackageX, TrendingUp, X, type LucideIcon } from "lucide-react";
import type { Product } from "@/lib/supabase";
import type { ProductSupplier } from "@/types/product";
import { cn } from "@/lib/utils";
import {
    deadStockScore,
    detectConsumptionAnomaly,
    splitOutMovements,
    type HistoryEntry,
} from "@/lib/utils/supply-forecasting";
import { useSupplierPos } from "@/hooks/use-supplier-pos";
import { useLanguage, useTextDir } from "@/hooks/use-language";

const COLLAPSE_KEY = "supplies.actionsFeed.collapsed";

interface Action {
    id: string;
    supply: Product;
    title: string;
    detail: string;
    tone: "amber" | "slate" | "sky";
    icon: LucideIcon;
    ctaLabel: string;
}

interface ActionsFeedProps {
    supplies: Product[];
    historyBySupply: Map<string, HistoryEntry[]>;
    /** Supplies the shared reorder rule says still need a PO (not snoozed, not on order). */
    needsOrderIds: Set<string>;
    onOpenSupply: (p: Product) => void;
}

const TONE_CLASSES: Record<
    Action["tone"],
    { card: string; iconWrap: string; cta: string }
> = {
    amber: {
        card: "bg-gradient-to-br from-amber-50 to-amber-50/30 border-amber-200/70 dark:from-amber-950/40 dark:to-amber-950/10 dark:border-amber-900/50",
        iconWrap: "bg-amber-100 text-amber-600 dark:bg-amber-900/50 dark:text-amber-300",
        cta: "bg-amber-500 hover:bg-amber-600 text-white",
    },
    slate: {
        card: "bg-gradient-to-br from-slate-50 to-slate-50/30 border-slate-200/70 dark:from-slate-950/40 dark:to-slate-950/10 dark:border-slate-900/50",
        iconWrap: "bg-slate-200 text-slate-600 dark:bg-slate-900/50 dark:text-slate-300",
        cta: "bg-slate-600 hover:bg-slate-700 text-white",
    },
    sky: {
        card: "bg-gradient-to-br from-sky-50 to-sky-50/30 border-sky-200/70 dark:from-sky-950/40 dark:to-sky-950/10 dark:border-sky-900/50",
        iconWrap: "bg-sky-100 text-sky-600 dark:bg-sky-900/50 dark:text-sky-300",
        cta: "bg-sky-500 hover:bg-sky-600 text-white",
    },
};

function primarySupplierOf(supply: Product): ProductSupplier | null {
    const raw = supply.suppliers;
    const list = Array.isArray(raw) ? raw : [];
    if (list.length === 0) return null;
    return list.find((s) => s?.is_primary) ?? list[0];
}

export function ActionsFeed({
    supplies,
    historyBySupply,
    needsOrderIds,
    onOpenSupply,
}: ActionsFeedProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const [collapsed, setCollapsed] = useState<boolean>(true);
    const [dismissed, setDismissed] = useState<Set<string>>(new Set());
    const { data: supplierPos = [] } = useSupplierPos();

    useEffect(() => {
        try {
            // Collapsed unless the member opened it: keeps the first supply row above the fold.
            if (localStorage.getItem(COLLAPSE_KEY) === "0") setCollapsed(false);
        } catch {}
    }, []);

    const toggleCollapsed = () => {
        setCollapsed((prev) => {
            const next = !prev;
            try {
                localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
            } catch {}
            return next;
        });
    };

    // Build a per-supplier drift flag from received POs (actual days vs quoted).
    const driftedSuppliers = useMemo(() => {
        const day = 24 * 60 * 60 * 1000;
        // Quoted lead-time lookup per supplier_name (lower-case key).
        const quotedBySupplier = new Map<string, number>();
        for (const s of supplies) {
            const raw = s.suppliers;
            const list = Array.isArray(raw) ? raw : [];
            for (const link of list) {
                const name = (link?.supplier_name ?? "").trim().toLowerCase();
                const lt = link?.lead_time_days;
                if (!name || typeof lt !== "number" || lt <= 0) continue;
                const existing = quotedBySupplier.get(name);
                if (existing == null || lt < existing) quotedBySupplier.set(name, lt);
            }
        }
        const drifted = new Set<string>();
        for (const po of supplierPos) {
            if (!po.received_at || !po.created_at) continue;
            const name = (po.supplier_name ?? "").trim().toLowerCase();
            if (!name) continue;
            const quoted = quotedBySupplier.get(name);
            if (!quoted) continue;
            const actualDays =
                (new Date(po.received_at).getTime() - new Date(po.created_at).getTime()) / day;
            if (actualDays > quoted * 1.3) drifted.add(name);
        }
        return drifted;
    }, [supplies, supplierPos]);

    const actions = useMemo<Action[]>(() => {
        const seen = new Set<string>();
        const out: Action[] = [];

        const push = (a: Action) => {
            if (seen.has(a.supply.id)) return;
            if (dismissed.has(a.id)) return;
            seen.add(a.supply.id);
            out.push(a);
        };

        // What to order is the card above this one (OrderTodayCard): a supply
        // listed there does not come back here for a second reason.
        for (const id of needsOrderIds) seen.add(id);

        // 1. Consumption spikes
        for (const s of supplies) {
            if (out.length >= 6) break;
            const entries = historyBySupply.get(s.id) ?? [];
            const { last7dOut, prior23dOut } = splitOutMovements(entries);
            const { isAnomaly, multiplier } = detectConsumptionAnomaly({
                last7dOut,
                prior23dOut,
            });
            if (!isAnomaly) continue;
            push({
                id: `spike:${s.id}`,
                supply: s,
                title: t("supplies.af.spike"),
                detail: t("supplies.af.spikeDetail", { multiplier: multiplier.toFixed(1) }),
                tone: "amber",
                icon: TrendingUp,
                ctaLabel: t("supplies.af.review"),
            });
        }

        // 2. Dead stock
        for (const s of supplies) {
            if (out.length >= 6) break;
            const stock = s.stock_quantity ?? 0;
            if (stock <= 0) continue;
            const entries = historyBySupply.get(s.id) ?? [];
            const { daysSinceLastOut } = splitOutMovements(entries);
            const score = deadStockScore({ daysSinceLastOut, stock });
            if (score !== "dead") continue;
            const label =
                daysSinceLastOut === null
                    ? t("supplies.af.noMovement")
                    : t("supplies.af.noMovementDays", { days: daysSinceLastOut });
            push({
                id: `dead:${s.id}`,
                supply: s,
                title: t("supplies.af.dead"),
                detail: label,
                tone: "slate",
                icon: PackageX,
                ctaLabel: t("supplies.af.open"),
            });
        }

        // 3. Lead-time drift
        for (const s of supplies) {
            if (out.length >= 6) break;
            const primary = primarySupplierOf(s);
            const name = (primary?.supplier_name ?? "").trim().toLowerCase();
            if (!name || !driftedSuppliers.has(name)) continue;
            push({
                id: `drift:${s.id}`,
                supply: s,
                title: t("supplies.af.drift"),
                detail: t("supplies.af.driftDetail", { supplier: primary?.supplier_name ?? t("supplies.af.supplierFallback") }),
                tone: "sky",
                icon: Clock,
                ctaLabel: t("supplies.af.open"),
            });
        }

        return out.slice(0, 6);
    }, [supplies, historyBySupply, needsOrderIds, driftedSuppliers, dismissed, t]);

    const dismissAction = (id: string) => {
        setDismissed((prev) => {
            const next = new Set(prev);
            next.add(id);
            return next;
        });
    };

    if (actions.length === 0) return null;

    return (
        <div className="space-y-2">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-muted">
                        {t("supplies.af.title")}
                    </span>
                    <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1.5 rounded-full bg-amber-700 text-white text-[11px] font-semibold tabular-nums">
                        {actions.length}
                    </span>
                </div>
                <button
                    type="button"
                    onClick={toggleCollapsed}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-muted hover:text-foreground transition-colors"
                    aria-expanded={!collapsed}
                >
                    {collapsed ? (
                        <>
                            <ChevronDown className="w-3.5 h-3.5" />
                            {t("supplies.af.expand")}
                        </>
                    ) : (
                        <>
                            <ChevronUp className="w-3.5 h-3.5" />
                            {t("supplies.af.collapse")}
                        </>
                    )}
                </button>
            </div>

            {!collapsed && (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3">
                    {actions.map((a, index) => {
                        const tone = TONE_CLASSES[a.tone];
                        // Only the most urgent card is filled; the rest stay quiet.
                        const lead = index === 0;
                        const Icon = a.icon;
                        return (
                            <div
                                key={a.id}
                                className={cn(
                                    "rounded-2xl border p-3.5 relative flex flex-col gap-2 shadow-sm",
                                    lead ? tone.card : "bg-[var(--card-bg)] border-[var(--card-border)]"
                                )}
                            >
                                <button
                                    type="button"
                                    onClick={() => dismissAction(a.id)}
                                    aria-label={t("supplies.af.dismiss")}
                                    className="absolute top-2 right-2 p-1 rounded-md text-muted hover:text-foreground hover:bg-white/60 transition-colors"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>

                                <div className="flex items-start gap-2.5 pr-6">
                                    <div
                                        className={cn(
                                            "w-8 h-8 rounded-xl flex items-center justify-center shrink-0",
                                            tone.iconWrap
                                        )}
                                    >
                                        <Icon className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0">
                                        <p dir={textDir} className="text-left text-[11px] font-semibold uppercase tracking-wide text-muted">
                                            {a.title}
                                        </p>
                                        <p className="text-sm font-semibold truncate">
                                            {a.supply.name}
                                        </p>
                                    </div>
                                </div>

                                <p dir={textDir} className="text-left text-[11px] text-foreground/80 line-clamp-2 min-h-[28px]">
                                    {a.detail}
                                </p>

                                <div className="flex items-center gap-2 mt-1">
                                    <button
                                        type="button"
                                        onClick={() => onOpenSupply(a.supply)}
                                        className={cn(
                                            "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all active:scale-[0.98]",
                                            lead
                                                ? cn("shadow-sm", tone.cta)
                                                : "ring-1 ring-[var(--card-border)] text-foreground hover:bg-[var(--background)]"
                                        )}
                                    >
                                        <Icon className="w-3.5 h-3.5" />
                                        {a.ctaLabel}
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
