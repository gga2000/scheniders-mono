"use client";

import { useLanguage } from "@/hooks/use-language";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
    Box,
    ChefHat,
    Info,
    Loader2,
    Plus,
    Trash2,
    Save,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { productRepository } from "@/lib/repositories/product-repository";
import { productWriteErrorKey } from "@/lib/product-write-error";
import type { Product } from "@/lib/supabase";
import { cn, formatIQD } from "@/lib/utils";
import { useAuth } from "@/components/auth/auth-provider";
import { WidgetLoadError } from "@/components/dashboard/widget-query-state";
import { toast } from "@/hooks/use-toast";

type BomUnit = "per_order" | "per_item" | "per_unit";

interface BomItemRow {
    id: string;
    product_id: string;
    supply_id: string;
    quantity: number;
    unit: BomUnit;
    notes: string | null;
}

interface DraftRule {
    // Either id (existing) or temp key (new).
    key: string;
    id: string | null;
    supply_id: string | null;
    quantity: number;
    unit: BomUnit;
}

const UNIT_COPY: Record<BomUnit, { label: string; short: string; description: string }> = {
    per_order: { label: "recipe.unit.perOrder", short: "recipe.unit.perOrder.short", description: "recipe.unit.perOrder.desc" },
    per_item: { label: "recipe.unit.perItem", short: "recipe.unit.perItem.short", description: "recipe.unit.perItem.desc" },
    per_unit: { label: "recipe.unit.perUnit", short: "recipe.unit.perUnit.short", description: "recipe.unit.perUnit.desc" },
};

interface RecipeSectionProps {
    productId: string | null;
    productName?: string;
}

export function RecipeSection({ productId, productName }: RecipeSectionProps) {
    const { t } = useLanguage();
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    const [drafts, setDrafts] = useState<DraftRule[] | null>(null);

    // Fetch supplies (as picker options).
    const { data: supplies = [] } = useQuery({
        queryKey: ["recipe-supplies", tenantId],
        enabled: !!tenantId,
        staleTime: 60_000,
        queryFn: async () => {
            if (!tenantId) return [] as Product[];
            const { data, error } = await supabase
                .from("products")
                .select("id, name, sku, stock_quantity, image_url")
                .eq("tenant_id", tenantId)
                .eq("is_supply", true)
                .or("is_archived.is.null,is_archived.eq.false")
                .order("name", { ascending: true });
            if (error) throw error;
            // Cost is not a readable column; product_costs_for returns supply costs.
            const costs = await productRepository.getProductCosts(tenantId, (data ?? []).map((s) => s.id));
            return (data ?? []).map((supply) => ({ ...supply, cost: costs.get(supply.id) ?? null })) as Product[];
        },
    });

    // Fetch existing rules for this product.
    const { data: savedRules, isLoadingError, refetch } = useQuery({
        queryKey: ["bom-items", productId, tenantId],
        enabled: !!productId && !!tenantId,
        staleTime: 60_000,
        queryFn: async () => {
            if (!productId || !tenantId) return [] as BomItemRow[];
            const { data, error } = await supabase
                .from("bom_items")
                .select("id, product_id, supply_id, quantity, unit, notes")
                .eq("product_id", productId)
                .eq("tenant_id", tenantId);
            if (error) throw error;
            return (data ?? []) as BomItemRow[];
        },
    });

    // Saving replaces the whole recipe, so nothing can be added or saved until
    // the saved one is here: on a failed read an empty list would erase it.
    const recipeLoaded = savedRules !== undefined;
    const rules = useMemo(() => savedRules ?? [], [savedRules]);

    // Seed drafts when rules land.
    const activeDrafts: DraftRule[] = useMemo(() => {
        if (drafts !== null) return drafts;
        return rules.map((r) => ({
            key: r.id,
            id: r.id,
            supply_id: r.supply_id,
            quantity: Number(r.quantity),
            unit: r.unit,
        }));
    }, [drafts, rules]);

    const supplyById = useMemo(() => {
        const m = new Map<string, Product>();
        for (const s of supplies) m.set(s.id, s);
        return m;
    }, [supplies]);

    // Running cost preview: (cost per supply × qty) summed across rules, per
    // single order line (per_unit treated as 1 unit for the preview).
    // null = a supply's cost is hidden from this member, so the total is unknown (never 0).
    const packagingCostPerLine = useMemo(() => {
        let total = 0;
        for (const d of activeDrafts) {
            if (!d.supply_id) continue;
            const s = supplyById.get(d.supply_id);
            if (!s) continue;
            if (s.cost == null) return null;
            total += s.cost * d.quantity;
        }
        return total;
    }, [activeDrafts, supplyById]);

    const isDirty = useMemo(() => {
        if (drafts === null) return false;
        if (drafts.length !== rules.length) return true;
        for (const d of drafts) {
            if (!d.id) return true;
            const existing = rules.find((r) => r.id === d.id);
            if (!existing) return true;
            if (
                existing.supply_id !== d.supply_id ||
                Number(existing.quantity) !== d.quantity ||
                existing.unit !== d.unit
            ) {
                return true;
            }
        }
        return false;
    }, [drafts, rules]);

    // A supply may appear once per unit (the database key is product, supply, unit).
    const duplicateKeys = useMemo(() => {
        const seen = new Set<string>();
        const dupes = new Set<string>();
        for (const d of activeDrafts) {
            if (!d.supply_id) continue;
            const k = `${d.supply_id}|${d.unit}`;
            if (seen.has(k)) dupes.add(d.key);
            seen.add(k);
        }
        return dupes;
    }, [activeDrafts]);
    const hasIncomplete = activeDrafts.some((d) => !d.supply_id || d.quantity <= 0);
    const canSave = recipeLoaded && duplicateKeys.size === 0 && !hasIncomplete;

    const saveMutation = useMutation({
        mutationFn: async () => {
            if (!productId || !tenantId) throw new Error("Missing product or tenant");
            const current = activeDrafts;

            // Save is disabled until every row is complete and unique; the database checks again.
            // One call: the recipe is replaced in one transaction, so a
            // refused row leaves the saved recipe exactly as it was.
            const { error } = await supabase.rpc("save_recipe", {
                p_product_id: productId,
                p_rows: current.map((d) => ({ id: d.id ?? null, supply_id: d.supply_id, quantity: d.quantity, unit: d.unit })),
            });
            if (error) throw error;
        },
        onSuccess: () => {
            toast.success(t("recipe.saved"));
            setDrafts(null);
            queryClient.invalidateQueries({ queryKey: ["bom-items", productId] });
            // The editor locks "supply" on supplies a recipe uses: recount them.
            queryClient.invalidateQueries({ queryKey: ["supply-recipe-uses"] });
        },
        onError: (err: Error) => {
            // The raw database message is English and technical: say which rule
            // broke when the database names one, else a generic retry line.
            const key = productWriteErrorKey(err);
            toast.error(t("recipe.saveFailed"), key === "products.errors.saveFailed" ? t("recipe.err.saveGeneric") : t(key));
        },
    });

    // ── Helpers ──
    const setRule = (key: string, patch: Partial<DraftRule>) => {
        setDrafts((prev) => {
            const base = prev ?? activeDrafts;
            return base.map((d) => (d.key === key ? { ...d, ...patch } : d));
        });
    };

    const addRule = () => {
        const key = `draft-${Math.random().toString(36).slice(2, 9)}`;
        setDrafts((prev) => {
            const base = prev ?? activeDrafts;
            return [
                ...base,
                {
                    key,
                    id: null,
                    supply_id: null,
                    quantity: 1,
                    unit: "per_item" as BomUnit,
                },
            ];
        });
    };

    const removeRule = (key: string) => {
        setDrafts((prev) => {
            const base = prev ?? activeDrafts;
            return base.filter((d) => d.key !== key);
        });
    };

    const discard = () => setDrafts(null);

    if (!productId) {
        return (
            <div className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-6 text-center text-sm text-muted">
                {t("recipe.saveFirst")}
            </div>
        );
    }

    return (
        <div className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--card-border)] flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center dark:bg-teal-500/15 dark:text-teal-300">
                        <ChefHat className="w-4 h-4" />
                    </div>
                    <div>
                        <h3 className="font-semibold text-sm">{t("recipe.title")}</h3>
                        <p className="text-[12px] text-muted mt-0.5 max-w-md">
                            {t("recipe.intro", { name: productName || t("recipe.thisProduct") })}
                        </p>
                    </div>
                </div>
                <div className="text-right shrink-0">
                    <div className="text-[10px] uppercase tracking-wide text-muted">
                        {t("recipe.packagingCost")}
                    </div>
                    <div className="text-sm font-semibold tabular-nums">
                        {packagingCostPerLine == null ? t("recipe.costUnknown") : formatIQD(packagingCostPerLine)}
                    </div>
                </div>
            </div>

            <div className="p-5 space-y-3">
                {isLoadingError ? (
                    <WidgetLoadError
                        className=""
                        title={t("common.loadFailedTitle")}
                        detail={t("common.loadFailedHint")}
                        onRetry={() => void refetch()}
                    />
                ) : !recipeLoaded ? (
                    <div className="py-8 text-center text-sm text-muted">
                        <Loader2 className="w-4 h-4 animate-spin inline-block mr-2" />
                        {t("recipe.loading")}
                    </div>
                ) : activeDrafts.length === 0 ? (
                    <EmptyRecipe onAdd={addRule} />
                ) : (
                    <div className="space-y-2">
                        {activeDrafts.map((d) => (
                            <RuleRow
                                key={d.key}
                                rule={d}
                                supplies={supplies}
                                takenSupplyIds={new Set(activeDrafts.flatMap((o) => (o.key !== d.key && o.unit === d.unit && o.supply_id ? [o.supply_id] : [])))}
                                duplicate={duplicateKeys.has(d.key)}
                                onChange={(patch) => setRule(d.key, patch)}
                                onRemove={() => removeRule(d.key)}
                            />
                        ))}
                    </div>
                )}

                {recipeLoaded && activeDrafts.length > 0 && (
                    <button
                        type="button"
                        onClick={addRule}
                        className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-dashed border-[var(--card-border)] text-sm text-muted hover:text-foreground hover:border-teal-300 transition-colors"
                    >
                        <Plus className="w-4 h-4" />
                        {t("recipe.addSupply")}
                    </button>
                )}

                {recipeLoaded && activeDrafts.length > 0 && (
                    <div className="rounded-xl bg-teal-50/60 border border-teal-100 px-3 py-2 text-[12px] text-teal-800 flex items-start gap-2 dark:bg-teal-500/15 dark:border-teal-500/30 dark:text-teal-300">
                        <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                        <p>{t("recipe.note")}</p>
                    </div>
                )}

                {/* Save / discard bar */}
                {recipeLoaded && isDirty && (
                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--card-border)]">
                        {!canSave && (
                            <p className="mr-auto text-[12px] text-muted">
                                {t(duplicateKeys.size > 0 ? "recipe.err.duplicate" : "recipe.err.incomplete")}
                            </p>
                        )}
                        <button
                            type="button"
                            onClick={discard}
                            disabled={saveMutation.isPending}
                            className="px-3 py-1.5 text-sm text-muted hover:text-foreground rounded-lg transition-colors disabled:opacity-60"
                        >
                            {t("recipe.discard")}
                        </button>
                        <button
                            type="button"
                            onClick={() => saveMutation.mutate()}
                            disabled={saveMutation.isPending || !canSave}
                            className={cn(
                                "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all",
                                "bg-teal-500 text-white hover:bg-teal-600 disabled:opacity-60 disabled:cursor-not-allowed"
                            )}
                        >
                            {saveMutation.isPending ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                                <Save className="w-3.5 h-3.5" />
                            )}
                            {t("recipe.save")}
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}

function EmptyRecipe({ onAdd }: { onAdd: () => void }) {
    const { t } = useLanguage();
    return (
        <div className="rounded-xl border border-dashed border-[var(--card-border)] py-8 text-center">
            <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center mx-auto mb-3 dark:bg-teal-500/15 dark:text-teal-300">
                <Box className="w-5 h-5" />
            </div>
            <p className="font-medium text-sm">{t("recipe.empty")}</p>
            <p className="text-[12px] text-muted mt-1 max-w-xs mx-auto">{t("recipe.emptyHint")}</p>
            <button
                type="button"
                onClick={onAdd}
                className="mt-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-teal-500 text-white text-sm font-medium hover:bg-teal-600"
            >
                <Plus className="w-4 h-4" />
                {t("recipe.addFirst")}
            </button>
        </div>
    );
}

interface RuleRowProps {
    rule: DraftRule;
    supplies: Product[];
    /** Supplies another row already lists with this row's unit. */
    takenSupplyIds: ReadonlySet<string>;
    duplicate: boolean;
    onChange: (patch: Partial<DraftRule>) => void;
    onRemove: () => void;
}

function RuleRow({ rule, supplies, takenSupplyIds, duplicate, onChange, onRemove }: RuleRowProps) {
    const { t } = useLanguage();
    const selected = supplies.find((s) => s.id === rule.supply_id);
    const lineCost = selected?.cost == null ? null : selected.cost * rule.quantity;

    return (
        <div className={cn("rounded-xl border bg-[var(--background)] p-3", duplicate ? "border-rose-300 dark:border-rose-500/50" : "border-[var(--card-border)]")}>
            <div className="grid grid-cols-1 md:grid-cols-[1fr_100px_160px_auto] gap-2 items-center">
                {/* Supply picker */}
                <select
                    value={rule.supply_id ?? ""}
                    onChange={(e) =>
                        onChange({ supply_id: e.target.value || null })
                    }
                    title={selected ? `${selected.name}${selected.sku ? ` · ${selected.sku}` : ""}` : undefined}
                    className="w-full min-w-0 text-ellipsis px-3 py-2 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] text-sm focus:outline-none focus:ring-2 focus:ring-teal-200"
                >
                    <option value="">{t("products.recipe.chooseSupply")}</option>
                    {supplies.map((s) => (
                        // Name only: the SKU would be cut off in the closed select; it shows on the line below.
                        <option key={s.id} value={s.id} disabled={takenSupplyIds.has(s.id) && s.id !== rule.supply_id}>
                            {s.name}
                        </option>
                    ))}
                </select>

                {/* Quantity */}
                <input
                    type="number"
                    min={0.01}
                    step="0.01"
                    value={rule.quantity}
                    onChange={(e) =>
                        onChange({
                            quantity: Math.max(
                                0.01,
                                parseFloat(e.target.value) || 0
                            ),
                        })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-200"
                />

                {/* Unit */}
                <select
                    value={rule.unit}
                    onChange={(e) =>
                        onChange({ unit: e.target.value as BomUnit })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] text-sm focus:outline-none focus:ring-2 focus:ring-teal-200"
                    title={t(UNIT_COPY[rule.unit].description)}
                >
                    {(
                        ["per_item", "per_unit", "per_order"] as const
                    ).map((u) => (
                        <option key={u} value={u}>
                            {t(UNIT_COPY[u].label)}
                        </option>
                    ))}
                </select>

                {/* Remove */}
                <button
                    type="button"
                    onClick={onRemove}
                    className="p-2 rounded-lg hover:bg-rose-50 hover:text-rose-600 text-muted transition-colors justify-self-end dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                    title={t("products.recipe.removeRule")}
                >
                    <Trash2 className="w-4 h-4" />
                </button>
            </div>

            {duplicate && (
                <p className="mt-2 text-[11px] text-rose-600 dark:text-rose-300">{t("recipe.err.duplicateRow")}</p>
            )}

            {/* Cost preview */}
            {selected && (
                <div className="mt-2 flex items-center justify-between text-[11px] text-muted">
                    <span dir="ltr" className="min-w-0 truncate text-left">
                        {/* bdi: an Arabic name stays one piece inside the Latin line. */}
                        {/* The select above shows the name; the line names the SKU when there is one. */}
                        {rule.quantity} × {selected.sku ? <span className="font-mono">{selected.sku}</span> : <bdi>{selected.name}</bdi>} @{" "}
                        <span className="tabular-nums">
                            {selected.cost == null ? "—" : formatIQD(selected.cost)}
                        </span>
                    </span>
                    <span className="shrink-0 font-semibold text-foreground tabular-nums">
                        {lineCost == null ? t("recipe.costHidden") : `${formatIQD(lineCost)} ${t(UNIT_COPY[rule.unit].short)}`}
                    </span>
                </div>
            )}
        </div>
    );
}
