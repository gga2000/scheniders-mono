"use client";

import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useCallback, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
    AlertTriangle,
    Box,
    ChevronDown,
    ChevronUp,
    Clock,
    Loader2,
    Package,
    Send,
    ShoppingCart,
    Truck,
    X,
} from "lucide-react";
import type { Product } from "@/lib/supabase";
import type { ProductSupplier } from "@/types/product";
import { cn, formatIQD } from "@/lib/utils";
import { useAuth } from "@/components/auth/auth-provider";
import { toast } from "@/hooks/use-toast";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePermission } from "@/hooks/use-permission";
import { PERMISSIONS } from "@/lib/permissions";
import { calcSuggestedQty, supplyReorderState, urgencyFor } from "@/lib/utils/supply-reorder";
import { purchaseOrderErrorKey } from "@/lib/po-error-message";
import { createPurchaseOrder, type NewPurchaseOrder } from "@/lib/repositories/purchase-orders";
import { saveOnce } from "@/lib/save-once";
import { PoSendConfirmDialog } from "./po-send-confirm-dialog";
import { useDraftPosBySupply, useDraftPoBySupplier, supplierKey } from "@/hooks/use-draft-pos-by-supply";
import { usePurchaseOrderActions } from "@/hooks/use-purchase-order-actions";
import type { PoStatusInfo } from "./po-status-chip";

interface ReorderItem {
    supply: Product;
    primarySupplier: ProductSupplier | null;
    dailyRate: number;
    daysUntilStockout: number | null;
    suggestedQty: number;
    unitCost: number;
    leadTimeDays: number;
    urgency: "critical" | "warning" | "ok";
    moq: number;
}

interface SupplierGroup {
    supplierName: string;
    supplierEmail: string;
    supplierContact: string;
    items: ReorderItem[];
    /** What the supplier's draft already orders for these supplies, at the draft's prices. */
    onDraftCost: number;
    /** What the new PO lines would add, at today's prices. */
    toAddCost: number;
}

const NO_SUPPLIER_KEY = "__no_supplier__";

interface ReorderDrawerProps {
    open: boolean;
    onClose: () => void;
    supplies: Product[];
    /** Outstanding quantity already on sent/confirmed/partial POs, per supply. */
    openPoBySupply?: Map<string, PoStatusInfo>;
    /** False while supplier links load or failed: lead times and suppliers would be defaults. */
    supplierLinksReady?: boolean;
    snoozedIds: Set<string>;
    onSnooze: (supplyId: string) => void;
    onUnsnooze: (supplyId: string) => void;
    /** Opens the supply so a supplier can be added; a supply without one cannot be ordered. */
    onAssignSupplier?: (supply: Product) => void;
}

export function ReorderDrawer({
    open,
    onClose,
    supplies,
    openPoBySupply,
    snoozedIds,
    onSnooze,
    onUnsnooze,
    onAssignSupplier,
    supplierLinksReady = true,
}: ReorderDrawerProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const { tenantId } = useAuth();
    const { can } = usePermission();
    const canSeeCost = can(PERMISSIONS.MANAGE_PRODUCTS) || can(PERMISSIONS.VIEW_FINANCIALS);
    const queryClient = useQueryClient();
    const [editedQty, setEditedQty] = useState<Record<string, number>>({});
    // The draft whose lines are shown before it is marked sent.
    const [confirmDraft, setConfirmDraft] = useState<{ id: string; number: string } | null>(null);
    const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set(["__all__"]));
    const [generating, setGenerating] = useState<Set<string>>(new Set());
    const [showSnoozed, setShowSnoozed] = useState(false);

    // A draft is not "on order" so its lines are still listed here; a second
    // Create PO would double the draft. Newest first, so the first match wins.
    const { changeStatus } = usePurchaseOrderActions();
    // Which supplies a draft actually lists: only those are "already on a draft".
    const { data: draftBySupply } = useDraftPosBySupply();
    const { data: draftBySupplier } = useDraftPoBySupplier();
    /** The supplier's one draft: new lines for this supplier are added to it. */
    const draftOf = (group: SupplierGroup) =>
        group.supplierName === NO_SUPPLIER_KEY ? undefined : draftBySupplier?.get(supplierKey(group.supplierName));


    // Derive reorder items grouped by supplier.
    const { supplierGroups, totalItems, snoozedCount, coveredCount } = useMemo(() => {
        const items: ReorderItem[] = [];
        let snoozed = 0;
        let covered = 0;

        for (const s of supplies) {
            // Stock already ordered counts: a second PO for it would double-buy.
            const onOrder = openPoBySupply?.get(s.id)?.quantity ?? 0;
            const { low, covered: isCovered, reorderPoint, dailyRate, daysUntilStockout, leadTimeDays, moq } =
                supplyReorderState(s, onOrder);
            if (!low) continue;

            if (snoozedIds.has(s.id)) {
                snoozed += 1;
                if (!showSnoozed) continue;
            }
            if (isCovered) {
                covered += 1;
                continue;
            }

            const suppliers = Array.isArray(s.suppliers) ? s.suppliers : [];
            const primary = suppliers.find((x) => x.is_primary) ?? suppliers[0] ?? null;
            // Reserved stock is spoken for: order against what is free.
            const free = Math.max(0, (s.stock_quantity ?? 0) - (s.reserved_quantity ?? 0));
            // A supplier cost of 0 is "not set", not a price: fall back to the supply's own cost.
            const unitCost = Math.round(
                primary?.unit_cost && primary.unit_cost > 0 ? primary.unit_cost : (s.cost ?? 0),
            );
            const suggested = calcSuggestedQty({
                leadTimeDays,
                dailyRate,
                reorderPoint,
                stock: free + onOrder,
                moq,
            });

            items.push({
                supply: s,
                primarySupplier: primary,
                dailyRate,
                daysUntilStockout,
                suggestedQty: suggested,
                unitCost,
                leadTimeDays,
                urgency: urgencyFor(daysUntilStockout, leadTimeDays),
                moq,
            });
        }

        const map = new Map<string, SupplierGroup>();
        for (const item of items) {
            const key = item.primarySupplier?.supplier_name || NO_SUPPLIER_KEY;
            if (!map.has(key)) {
                map.set(key, {
                    supplierName: key,
                    supplierEmail: item.primarySupplier?.supplier_email ?? "",
                    supplierContact: item.primarySupplier?.supplier_contact ?? "",
                    items: [],
                    onDraftCost: 0,
                    toAddCost: 0,
                });
            }
            const g = map.get(key)!;
            // A drafted supply costs what its draft orders, at the draft's price;
            // the rest is what a new PO would add, at today's price.
            const drafted = draftBySupply?.get(item.supply.id);
            g.items.push(item);
            if (drafted) g.onDraftCost += drafted.quantity * (drafted.unitCost ?? item.unitCost);
            else g.toAddCost += (editedQty[item.supply.id] ?? item.suggestedQty) * item.unitCost;
        }

        const groups = Array.from(map.values()).sort((a, b) => {
            const aCrit = a.items.some((i) => i.urgency === "critical");
            const bCrit = b.items.some((i) => i.urgency === "critical");
            if (aCrit && !bCrit) return -1;
            if (!aCrit && bCrit) return 1;
            return b.items.length - a.items.length;
        });

        const order = { critical: 0, warning: 1, ok: 2 } as const;
        for (const g of groups) {
            g.items.sort((a, b) => order[a.urgency] - order[b.urgency]);
        }

        return {
            supplierGroups: groups,
            totalItems: items.length,
            snoozedCount: snoozed,
            coveredCount: covered,
        };
    }, [supplies, openPoBySupply, snoozedIds, editedQty, showSnoozed, draftBySupply]);

    const toggleGroup = useCallback((name: string) => {
        setExpandedGroups((prev) => {
            const next = new Set(prev);
            if (next.has(name)) next.delete(name);
            else next.add(name);
            return next;
        });
    }, []);

    const generatePO = useMutation({
        mutationFn: async (group: SupplierGroup) => {
            if (!tenantId) throw new Error("No tenant");
            const lines = group.items.filter((item) => !draftBySupply?.has(item.supply.id)).map((item) => ({
                productId: item.supply.id,
                quantityOrdered: editedQty[item.supply.id] ?? item.suggestedQty,
                unitCost: item.unitCost,
            }));
            const maxLeadTime = Math.max(...group.items.map((i) => i.leadTimeDays));

            // One database call: number, header, lines and total in a single
            // transaction, so a failure never leaves an empty or half-priced draft.
            const po: NewPurchaseOrder = {
                tenantId,
                supplierName: group.supplierName,
                supplierContact: group.supplierContact || null,
                supplierEmail: group.supplierEmail || null,
                // Baghdad calendar day (UTC+3), like the database numbering.
                expectedDate: new Date(Date.now() + 3 * 3_600_000 + maxLeadTime * 86_400_000)
                    .toISOString()
                    .split("T")[0],
                lines,
            };
            // A repeat would add the quantities to the supplier's draft again.
            const created = await saveOnce("purchase-order", po, (requestId) => createPurchaseOrder({ ...po, requestId }));
            return { poNumber: created.poNumber, itemCount: lines.length, addedToDraft: draftOf(group)?.id === created.id };
        },
        // Returned so the mutation (and the "generating" spinner) waits for the
        // refreshed lists: a fast second click cannot raise a duplicate PO.
        onSuccess: (result) => {
            toast.success(
                result.addedToDraft
                    ? t("supplies.ro.addedToDraft", { number: result.poNumber, count: result.itemCount })
                    : t("supplies.ro.poCreated", { number: result.poNumber, count: result.itemCount })
            );
            return Promise.all([
                queryClient.invalidateQueries({ queryKey: ["supply-usage-30d"] }),
                queryClient.invalidateQueries({ queryKey: ["open-pos-by-supply"] }),
                queryClient.invalidateQueries({ queryKey: ["supplies-open-pos"] }),
                queryClient.invalidateQueries({ queryKey: ["supplier-pos"] }),
                queryClient.invalidateQueries({ queryKey: ["draft-pos-by-supply"] }),
            ]);
        },
        onError: (err: unknown) => {
            toast.error(t("supplies.ro.poFailed", { message: t(purchaseOrderErrorKey(err)) }));
        },
    });

    const handleGenerate = useCallback(
        async (group: SupplierGroup) => {
            if (!supplierLinksReady) {
                toast.error(t("supplies.ro.linksNotReady"));
                return;
            }
            const uncosted = group.items.filter((i) => i.unitCost <= 0 && !draftBySupply?.has(i.supply.id));
            if (uncosted.length > 0) {
                // A zero-cost line would create a PO that understates what is owed.
                toast.error(
                    canSeeCost
                        ? t("supplies.ro.missingCost", { names: uncosted.map((i) => i.supply.name).join(", ") })
                        : t("supplies.ro.noCostAccess")
                );
                return;
            }
            setGenerating((prev) => new Set(prev).add(group.supplierName));
            try {
                await generatePO.mutateAsync(group);
            } finally {
                setGenerating((prev) => {
                    const next = new Set(prev);
                    next.delete(group.supplierName);
                    return next;
                });
            }
        },
        [generatePO, t, canSeeCost, supplierLinksReady, draftBySupply]
    );

    // «اطلب الكل»: one draft PO per supplier, for everything not on a draft yet.
    const orderable = supplierGroups.filter(
        (g) => g.supplierName !== NO_SUPPLIER_KEY && g.items.some((i) => !draftBySupply?.has(i.supply.id)),
    );
    const orderableCost = orderable.reduce((sum, g) => sum + g.toAddCost, 0);
    const orderAll = async () => {
        // One at a time: each refreshes the drafts the next one reads.
        for (const group of orderable) await handleGenerate(group);
    };

    return (
        <AnimatePresence>
            {open && (
                <>
                    {/* Backdrop */}
                    <motion.div
                        key="backdrop"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        onClick={onClose}
                        className="fixed inset-0 z-40 bg-slate-900/30 backdrop-blur-sm"
                    />

                    {/* Drawer */}
                    <motion.aside
                        key="drawer"
                        initial={{ x: "100%" }}
                        animate={{ x: 0 }}
                        exit={{ x: "100%" }}
                        transition={{ type: "spring", stiffness: 320, damping: 36 }}
                        className="fixed inset-y-0 right-0 z-50 w-full max-w-xl bg-[var(--card-bg)] border-l border-[var(--card-border)] shadow-2xl flex flex-col"
                        role="dialog"
                        aria-label={t("supplies.ro.title")}
                    >
                        {/* Header */}
                        <div className="px-5 py-4 border-b border-[var(--card-border)] flex items-start justify-between gap-3">
                            <div>
                                <h3 className="text-lg font-semibold flex items-center gap-2">
                                    <ShoppingCart className="w-5 h-5 text-teal-600 dark:text-teal-300" />
                                    {t("supplies.ro.title")}
                                </h3>
                                <p dir={textDir} className="text-left text-xs text-muted mt-0.5">
                                    {totalItems > 0
                                        ? t("supplies.ro.summary", { items: totalItems, groups: supplierGroups.length })
                                        : t("supplies.ro.allGood")}
                                </p>
                            </div>
                            <button
                                onClick={onClose}
                                className="p-1.5 rounded-lg hover:bg-[var(--background)] text-muted"
                                aria-label={t("supplies.ro.close")}
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {coveredCount > 0 && (
                            <p dir={textDir} className="text-left px-5 py-2 border-b border-[var(--card-border)] text-xs text-muted">
                                {t("supplies.ro.coveredByPo", { count: coveredCount })}
                            </p>
                        )}

                        {/* Snooze toggle */}
                        {snoozedCount > 0 && (
                            <div className="px-5 py-2 border-b border-[var(--card-border)] flex items-center justify-between text-xs">
                                <span className="text-muted">
                                    {t("supplies.ro.snoozedCount", { count: snoozedCount })}
                                </span>
                                <button
                                    onClick={() => setShowSnoozed((v) => !v)}
                                    className="font-medium text-teal-600 hover:text-teal-700 dark:text-teal-300 dark:hover:text-teal-300"
                                >
                                    {showSnoozed ? t("supplies.ro.hideSnoozed") : t("supplies.ro.showSnoozed")}
                                </button>
                            </div>
                        )}

                        {/* Body */}
                        <div className="flex-1 overflow-y-auto">
                            {supplierGroups.length === 0 ? (
                                <EmptyState snoozedCount={snoozedCount} />
                            ) : (
                                <div className="divide-y divide-[var(--card-border)]">
                                    {supplierGroups.map((group) => {
                                        const isExpanded =
                                            expandedGroups.has("__all__") ||
                                            expandedGroups.has(group.supplierName);
                                        const isGenerating = generating.has(
                                            group.supplierName
                                        );
                                        // A supply already on a draft is being handled.
                                        const hasCritical = group.items.some(
                                            (i) => i.urgency === "critical" && !draftBySupply?.has(i.supply.id)
                                        );
                                        const noSupplier =
                                            group.supplierName === NO_SUPPLIER_KEY;

                                        return (
                                            <div key={group.supplierName}>
                                                {/* Group header */}
                                                <div role="button" tabIndex={0}
                                                    onClick={() =>
                                                        toggleGroup(group.supplierName)
                                                    }
                                                    className={cn(
                                                        "w-full px-5 py-3 flex items-center justify-between gap-3 hover:bg-[var(--background)]/50 transition-colors text-left cursor-pointer",
                                                        hasCritical &&
                                                            "bg-rose-50/40 dark:bg-rose-950/30"
                                                    )}
                                                >
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <div
                                                            className={cn(
                                                                "w-9 h-9 rounded-xl flex items-center justify-center shrink-0",
                                                                hasCritical
                                                                    ? "bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300"
                                                                    : "bg-teal-50 text-teal-600 dark:bg-teal-500/15 dark:text-teal-300"
                                                            )}
                                                        >
                                                            <Truck className="w-4 h-4" />
                                                        </div>
                                                        <div className="min-w-0">
                                                            <div dir="auto" className="text-left font-semibold text-sm truncate">
                                                                {group.supplierName === NO_SUPPLIER_KEY ? t("supplies.ro.noSupplier") : group.supplierName}
                                                            </div>
                                                            <div className="text-[11px] text-muted flex items-center gap-2 mt-0.5 whitespace-nowrap">
                                                                <span>
                                                                    {group.items.length === 1
                                                                        ? t("supplies.ro.itemOne")
                                                                        : t("supplies.ro.items", { count: group.items.length })}
                                                                </span>
                                                                <span>·</span>
                                                                {noSupplier ? (
                                                                    <span dir={textDir}>{t("supplies.ro.noSupplierHint")}</span>
                                                                ) : (
                                                                    <span dir={textDir} className="font-medium tabular-nums">
                                                                        {group.onDraftCost > 0 && group.toAddCost > 0
                                                                            ? t("supplies.ro.splitTotal", { onDraft: formatIQD(group.onDraftCost), toAdd: formatIQD(group.toAddCost) })
                                                                            : formatIQD(group.onDraftCost + group.toAddCost)}
                                                                    </span>
                                                                )}
                                                                {hasCritical && (
                                                                    <>
                                                                        <span>·</span>
                                                                        <span className="inline-flex items-center gap-1 text-rose-600 font-medium dark:text-rose-300">
                                                                            <AlertTriangle className="w-3 h-3" />
                                                                            {t("supplies.ro.critical")}
                                                                        </span>
                                                                    </>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-2 shrink-0">
                                                        {(() => {
                                                            const draft = draftOf(group);
                                                            if (!draft) return null;
                                                            // The draft already holds this order: the next step is sending it.
                                                            return (
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        setConfirmDraft(draft);
                                                                    }}
                                                                    disabled={changeStatus.isPending}
                                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 bg-slate-800 text-white hover:bg-slate-700 disabled:opacity-60 dark:bg-slate-200 dark:text-slate-900 dark:hover:bg-white"
                                                                >
                                                                    {changeStatus.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                                                                    <span dir={textDir}>{t("supplies.ro.sendDraft", { number: draft.number })}</span>
                                                                </button>
                                                            );
                                                        })()}
                                                        {/* Supplies the draft does not list yet: the button adds them to it (or starts one). */}
                                                        {!noSupplier && group.items.some((i) => !draftBySupply?.has(i.supply.id)) && (
                                                            <button
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    void handleGenerate(
                                                                        group
                                                                    );
                                                                }}
                                                                disabled={isGenerating}
                                                                className={cn(
                                                                    "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all",
                                                                    "bg-teal-500 text-white hover:bg-teal-600 disabled:opacity-60 disabled:cursor-not-allowed"
                                                                )}
                                                            >
                                                                {isGenerating ? (
                                                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                                ) : (
                                                                    <ShoppingCart className="w-3.5 h-3.5" />
                                                                )}
                                                                <span dir={textDir}>
                                                                    {isGenerating
                                                                        ? t("supplies.ro.creating")
                                                                        : draftOf(group)
                                                                        ? t("supplies.ro.addToDraft", { number: draftOf(group)?.number ?? "" })
                                                                        : t("supplies.ro.createPo")}
                                                                </span>
                                                            </button>
                                                        )}
                                                        {isExpanded ? (
                                                            <ChevronUp className="w-4 h-4 text-muted" />
                                                        ) : (
                                                            <ChevronDown className="w-4 h-4 text-muted" />
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Group items */}
                                                {isExpanded && (
                                                    <div className="px-5 pb-4 space-y-2">
                                                        {(() => {
                                                            const draft = draftOf(group);
                                                            if (!draft) return null;
                                                            const allOnDraft = group.items.every((i) => draftBySupply?.get(i.supply.id)?.id === draft.id);
                                                            return (
                                                                <p dir={textDir} className="text-left rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                                                                    {allOnDraft
                                                                        ? t("supplies.ro.onDraftGroup", { number: draft.number })
                                                                        : t("supplies.ro.onDraftSome", { number: draft.number })}
                                                                </p>
                                                            );
                                                        })()}
                                                        {group.items.map((item) => (
                                                            <ReorderItemRow
                                                                key={item.supply.id}
                                                                item={item}
                                                                editedQty={editedQty}
                                                                // A draft already holds this group's quantities:
                                                                // editing here would change nothing that is sent.
                                                                draftQty={draftBySupply?.get(item.supply.id)?.quantity ?? null}
                                                                draftUnitCost={draftBySupply?.get(item.supply.id)?.unitCost ?? null}
                                                                onAssignSupplier={noSupplier && onAssignSupplier ? () => onAssignSupplier(item.supply) : undefined}
                                                                snoozed={snoozedIds.has(
                                                                    item.supply.id
                                                                )}
                                                                onQtyChange={(qty) =>
                                                                    setEditedQty((prev) => ({
                                                                        ...prev,
                                                                        [item.supply.id]:
                                                                            qty,
                                                                    }))
                                                                }
                                                                onSnooze={() =>
                                                                    onSnooze(item.supply.id)
                                                                }
                                                                onUnsnooze={() =>
                                                                    onUnsnooze(
                                                                        item.supply.id
                                                                    )
                                                                }
                                                            />
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {orderable.length > 0 && (
                            <div className="flex items-center justify-between gap-4 border-t border-[var(--card-border)] px-5 py-4">
                                <p dir={textDir} className="text-left text-xs text-muted">
                                    {t("supplies.ro.allHint")}
                                </p>
                                <button
                                    type="button"
                                    onClick={() => void orderAll()}
                                    disabled={generating.size > 0}
                                    className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-[var(--ink)] px-5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                                >
                                    {generating.size > 0 ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ShoppingCart className="h-4 w-4" aria-hidden />}
                                    <span dir={textDir}>{t("supplies.ro.orderAll", { total: formatIQD(orderableCost) })}</span>
                                </button>
                            </div>
                        )}
                    </motion.aside>
                    {confirmDraft && (
                        <PoSendConfirmDialog
                            open
                            onOpenChange={(next) => {
                                if (!next) setConfirmDraft(null);
                            }}
                            poId={confirmDraft.id}
                            poNumber={confirmDraft.number}
                            sending={changeStatus.isPending}
                            onSend={() =>
                                changeStatus.mutate(
                                    { poId: confirmDraft.id, status: "sent" },
                                    {
                                        onSuccess: () => {
                                            toast.success(t("supplies.po.sentToast", { number: confirmDraft.number }));
                                            setConfirmDraft(null);
                                        },
                                        onError: (err: unknown) => toast.error(t("supplies.po.failed", { message: t(purchaseOrderErrorKey(err)) })),
                                    },
                                )
                            }
                        />
                    )}
                </>
            )}
        </AnimatePresence>
    );
}

function EmptyState({ snoozedCount }: { snoozedCount: number }) {
    const { t } = useLanguage();
    return (
        <div className="flex flex-col items-center justify-center text-center px-6 py-16">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3 dark:bg-emerald-500/15 dark:text-emerald-300">
                <Package className="w-6 h-6" />
            </div>
            <p className="font-semibold">{t("supplies.ro.healthy")}</p>
            <p className="text-sm text-muted mt-1 max-w-xs">
                {t("supplies.ro.nothingBelow")}
                {snoozedCount > 0 && ` ${t("supplies.ro.hiddenSnoozed", { count: snoozedCount })}`}
            </p>
        </div>
    );
}

interface ReorderItemRowProps {
    item: ReorderItem;
    editedQty: Record<string, number>;
    snoozed: boolean;
    onQtyChange: (qty: number) => void;
    /** What the draft this supply is on orders; null when it is on no draft. */
    draftQty: number | null;
    /** The draft's own price per unit; null when unknown (today's price is shown). */
    draftUnitCost?: number | null;
    /** Set for a supply with no supplier: it shows this instead of a quantity. */
    onAssignSupplier?: () => void;
    onSnooze: () => void;
    onUnsnooze: () => void;
}

function ReorderItemRow({
    item,
    editedQty,
    snoozed,
    onQtyChange,
    draftQty,
    draftUnitCost = null,
    onAssignSupplier,
    onSnooze,
    onUnsnooze,
}: ReorderItemRowProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const qty = draftQty ?? editedQty[item.supply.id] ?? item.suggestedQty;
    // A drafted line is priced as the draft prices it.
    const unitCost = draftQty !== null && draftUnitCost !== null ? draftUnitCost : item.unitCost;
    const lineCost = qty * unitCost;

    return (
        <div
            className={cn(
                "rounded-xl ring-1 ring-[var(--card-border)] bg-[var(--card-bg)] px-3 py-2.5",
                snoozed && "opacity-60"
            )}
        >
            <div className="flex items-start gap-3">
                {/* Image/icon */}
                <div className="w-10 h-10 rounded-lg overflow-hidden bg-[var(--background)] flex items-center justify-center ring-1 ring-[var(--card-border)] shrink-0">
                    {item.supply.image_url ? (
                        <ThumbImg
                            size={40}
                            src={item.supply.image_url}
                            alt={item.supply.name}
                            className="w-full h-full object-cover"
                            loading="lazy"
                        />
                    ) : (
                        <Box className="w-5 h-5 text-teal-600 dark:text-teal-300" />
                    )}
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                            <div dir="auto" className="text-left font-medium text-sm truncate">
                                {item.supply.name}
                            </div>
                            <div className="text-[11px] text-muted font-mono mt-0.5">
                                {item.supply.sku || t("supplies.ro.noSku")}
                            </div>
                        </div>
                        <UrgencyChip urgency={item.urgency} days={item.daysUntilStockout} />
                    </div>

                    {/* Stats row */}
                    <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
                        <Stat
                            label={t("supplies.ro.onHand")}
                            value={`${item.supply.stock_quantity ?? 0}`}
                            tone="muted"
                        />
                        <Stat
                            label={t("supplies.ro.velocity")}
                            value={
                                item.dailyRate > 0
                                    ? t("supplies.ro.perDay", { n: item.dailyRate.toFixed(1) })
                                    : "—"
                            }
                            tone="muted"
                        />
                        <Stat
                            label={t("supplies.ro.leadTime")}
                            value={item.primarySupplier ? t("supplies.ro.leadDaysShort", { count: item.leadTimeDays }) : "—"}
                            tone="muted"
                        />
                    </div>

                    {/* A drafted row shows the draft's amount; the group note says where to change it. */}
                    {draftQty !== null && (
                        <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-muted tabular-nums">
                            <span dir={textDir}>
                                {t("supplies.ro.onDraftQty", { count: draftQty })}
                                {unitCost > 0 && ` × ${formatIQD(unitCost)}`}
                            </span>
                            {unitCost > 0 && (
                                <span className="text-sm font-semibold text-foreground">{formatIQD(lineCost)}</span>
                            )}
                        </div>
                    )}
                    {onAssignSupplier && (
                        <div className="mt-2.5 flex justify-end">
                            <button
                                type="button"
                                onClick={onAssignSupplier}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium ring-1 ring-[var(--card-border)] hover:bg-[var(--background)]"
                            >
                                <Truck className="w-3.5 h-3.5" />
                                {t("supplies.ro.addSupplier")}
                            </button>
                        </div>
                    )}
                    {/* Qty editor + actions */}
                    {draftQty === null && !onAssignSupplier && (
                    <div className="mt-2.5 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <label className="text-[11px] text-muted uppercase tracking-wide">
                                    {t("supplies.ro.qty")}
                                </label>
                                <input
                                    type="number"
                                    min={1}
                                    step={Math.max(1, item.moq)}
                                    value={qty}
                                    onChange={(e) =>
                                        onQtyChange(
                                            Math.max(1, parseInt(e.target.value, 10) || 1)
                                        )
                                    }
                                    className="w-20 px-2 py-1 rounded-lg border border-[var(--card-border)] bg-[var(--background)] text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-200"
                                />
                                <span className="text-[11px] text-muted tabular-nums">
                                    {item.unitCost > 0 ? `× ${formatIQD(item.unitCost)}` : t("supplies.ro.noCost")}
                                </span>
                            </div>
                        <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold tabular-nums">
                                {formatIQD(lineCost)}
                            </span>
                            {snoozed ? (
                                <button
                                    onClick={onUnsnooze}
                                    className="text-[11px] px-2 py-1 rounded-lg hover:bg-[var(--background)] text-muted"
                                    title={t("supplies.ro.unsnooze")}
                                >
                                    {t("supplies.ro.unsnooze")}
                                </button>
                            ) : (
                                <button
                                    onClick={onSnooze}
                                    className="text-[11px] px-2 py-1 rounded-lg hover:bg-[var(--background)] text-muted"
                                    title={t("supplies.ro.snoozeTitle")}
                                >
                                    {t("supplies.ro.snooze")}
                                </button>
                            )}
                        </div>
                    </div>
                    )}
                </div>
            </div>
        </div>
    );
}

function Stat({
    label,
    value,
    tone,
}: {
    label: string;
    value: string;
    tone: "muted" | "critical";
}) {
    return (
        <div className="rounded-lg bg-[var(--background)] px-2 py-1 ring-1 ring-[var(--card-border)]/60">
            <div className="text-[11px] text-muted">{label}</div>
            <div
                className={cn(
                    "text-sm font-semibold tabular-nums",
                    tone === "critical" ? "text-rose-600 dark:text-rose-300" : "text-foreground"
                )}
            >
                {value}
            </div>
        </div>
    );
}

function UrgencyChip({
    urgency,
    days,
}: {
    urgency: ReorderItem["urgency"];
    days: number | null;
}) {
    const { t } = useLanguage();
    if (urgency === "critical") {
        return (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 text-rose-700 ring-1 ring-rose-100 px-2 py-0.5 text-[11px] font-medium dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30">
                <AlertTriangle className="w-3 h-3" />
                {days !== null
                    ? days <= 0
                        ? t("supplies.ro.outNow")
                        : t("supplies.ro.daysLeft", { days: t("supplies.sp.leadDays", { count: days }) })
                    : t("supplies.ro.critical")}
            </span>
        );
    }
    if (urgency === "warning") {
        return (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-700 ring-1 ring-amber-100 px-2 py-0.5 text-[11px] font-medium dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30">
                <Clock className="w-3 h-3" />
                {days !== null ? t("supplies.ro.daysLeft", { days: t("supplies.sp.leadDays", { count: days }) }) : t("supplies.ro.atRisk")}
            </span>
        );
    }
    return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-700 ring-1 ring-amber-100 px-2 py-0.5 text-[11px] font-medium dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30">
            {t("supplies.ro.belowReorder")}
        </span>
    );
}
