"use client";

import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { useModalFocus } from "@scheniders/ui/focus-return";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
    X,
    XCircle,
    PackageX,
    MessageSquare,
    Pencil,
    Check,
    Truck,
    ShieldCheck,
    ShieldAlert,
    Package,
} from "lucide-react";
import { Switch } from "@scheniders/ui/switch";
import { cn, formatIQD } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import { usePermission } from "@/hooks/use-permission";
import { PERMISSIONS } from "@/lib/permissions";
import { useOrderReasons, useReasonUsage } from "@/hooks/use-order-reasons";
import { useShieldCountingReasons } from "@/hooks/use-shield-excuse";
import { ReasonListEditor } from "@/components/orders/reason-list-editor";
import { PlanTabLock } from "@/components/plans/plan-gate";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { useUpgradeStore } from "@/store/use-upgrade-store";
import {
    reasonUsageCount,
    reasonColorDot,
    isFallbackReason,
    dedupeReasonsByLabel,
    type OrderReason,
} from "@/lib/order-reasons";
import { closeStockEffect } from "@/lib/orders/close-stock-effect";
import { orderListTotal } from "@/lib/order-money";
import type { Order } from "@/types/order";

interface CancellationReasonDialogProps {
    open: boolean;
    onClose: () => void;
    /**
     * reasonId is the stable order_reasons.id when available (omitted for
     * free-text/fallback). ourFault: staff marked it the store's or courier's
     * fault, so the customer loses no Shield Trust points.
     */
    onConfirm: (reason: string, reasonId: string | undefined, ourFault: boolean) => void;
    customerName?: string;
    orderId?: string;
    /** The order being closed: the header summary and the stock line read it. */
    order?: Order | null;
    type?: "cancel" | "reject";
}

/** Reasons in the merchant's order, with the free-text one ("other") always last. */
function pickerReasons(all: OrderReason[]): OrderReason[] {
    const active = dedupeReasonsByLabel(all.filter((r) => r.is_active));
    return [...active.filter((r) => !r.requires_note), ...active.filter((r) => r.requires_note)];
}

export function CancellationReasonDialog({
    open,
    onClose,
    onConfirm,
    customerName,
    orderId,
    order,
    type = "cancel",
}: CancellationReasonDialogProps) {
    const modalRef = useModalFocus<HTMLElement>(open);
    const isReject = type === "reject";
    const kind = isReject ? "reject" : "cancel";
    const closingStatus = isReject ? "rejected" : "cancelled";

    const { can } = usePermission();
    const isAdmin = can(PERMISSIONS.ACCESS_SETTINGS);

    const { reasons: allReasons, isFallback, isLoading } = useOrderReasons(kind, { enabled: open });
    // Editing the reasons and the count beside each are Team's (orders.pro,
    // round 8). Picking a reason stays open on every plan.
    const reasonsPro = usePlanFeature("orders.pro").allowed;
    const showUpgrade = useUpgradeStore((s) => s.show);
    const { usage } = useReasonUsage(kind, { enabled: open && reasonsPro });
    const reduceMotion = useReducedMotion();

    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [customReason, setCustomReason] = useState("");
    const [editMode, setEditMode] = useState(false);
    const [ourFault, setOurFault] = useState(false);

    const activeReasons = useMemo(() => pickerReasons(allReasons), [allReasons]);
    const selected = activeReasons.find((r) => r.id === selectedId) || null;
    const needsNote = selected?.requires_note ?? false;

    const { data: countingLabels } = useShieldCountingReasons(
        closingStatus,
        activeReasons.map((r) => r.label_ar),
        open,
    );

    const counts = useMemo(() => {
        const m: Record<string, number> = {};
        if (!reasonsPro) return m;
        for (const r of activeReasons) m[r.id] = reasonUsageCount(usage, r);
        return m;
    }, [activeReasons, usage, reasonsPro]);
    const maxCount = useMemo(
        () =>
            Math.max(
                1,
                ...activeReasons.filter((r) => !r.requires_note).map((r) => counts[r.id] ?? 0),
            ),
        [activeReasons, counts],
    );
    const topReasonId = useMemo(() => {
        let bestId: string | null = null;
        let best = 0;
        for (const r of activeReasons) {
            if (r.requires_note) continue;
            const c = counts[r.id] ?? 0;
            if (c > best) {
                best = c;
                bestId = r.id;
            }
        }
        return best > 0 ? bestId : null;
    }, [activeReasons, counts]);

    // Does the picked reason cost the customer Trust points? Shield reads the
    // reason's saved label; a typed reason on a shop without saved reasons is
    // scored by what was typed, so it can't be known here. Unknown (or the
    // check still loading) offers the switch, as before.
    const trust: "counts" | "safe" | "unknown" = !selected
        ? "unknown"
        : !countingLabels || (selected.requires_note && isFallbackReason(selected))
            ? "unknown"
            : countingLabels.has(selected.label_ar)
                ? "counts"
                : "safe";
    const showFaultSwitch = trust !== "safe";

    const stock = order ? closeStockEffect(order) : null;
    const pieces = order ? order.items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0) : 0;
    const name = order?.customer_name || customerName;

    const { t } = useLanguage();
    const headerTitle = orderId
        ? t(isReject ? "orders.cxl.rejectTitleNo" : "orders.cxl.cancelTitleNo", { id: orderId })
        : t(isReject ? "orders.cxl.rejectTitle" : "orders.cxl.cancelTitle");
    const stageBadge = t(isReject ? "orders.cxl.afterShip" : "orders.cxl.beforeShip");
    const stageHint = t(isReject ? "orders.cxl.rejectDesc" : "orders.cxl.cancelDesc");
    const confirmButtonText = t(isReject ? "orders.cxl.confirmReject" : "orders.cxl.confirmCancel");
    const customPlaceholder = t(isReject ? "orders.cxl.typeReject" : "orders.cxl.typeCancel");
    const StageIcon = isReject ? PackageX : XCircle;
    const canConfirm = !!selected && (!needsNote || !!customReason.trim());

    const handleClose = () => {
        setSelectedId(null);
        setCustomReason("");
        setEditMode(false);
        setOurFault(false);
        onClose();
    };

    const handleConfirm = () => {
        if (!selected) return;
        const reason = needsNote ? customReason.trim() : selected.label_ar;
        if (!reason) return;
        const reasonId = isFallbackReason(selected) ? undefined : selected.id;
        onConfirm(reason, reasonId, showFaultSwitch && ourFault);
        handleClose();
    };

    // Reads the current edit mode and close handler at key-press time, so the
    // listener only needs re-binding when the dialog opens or closes.
    const onEscape = useEffectEvent(() => {
        if (editMode) setEditMode(false);
        else handleClose();
    });

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") onEscape();
        };
        document.addEventListener("keydown", onKey);
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            document.removeEventListener("keydown", onKey);
            document.body.style.overflow = prevOverflow;
        };
    }, [open]);

    if (!open) return null;

    const accentText = isReject ? "text-orange-600 dark:text-orange-400" : "text-rose-600 dark:text-rose-400";
    const accentHover = isReject
        ? "hover:bg-orange-100 dark:hover:bg-orange-500/20"
        : "hover:bg-rose-100 dark:hover:bg-rose-500/20";

    return (
        <AnimatePresence>
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm max-md:items-end max-md:p-0 max-md:backdrop-blur-none"
                onClick={handleClose}
            >
                <motion.div
                    ref={modalRef}
                    role="dialog"
                    aria-modal="true"
                    aria-label={headerTitle}
                    initial={{ opacity: 0, scale: 0.97, y: 12 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.97, y: 12 }}
                    transition={{ duration: reduceMotion ? 0 : 0.16 }}
                    onClick={(e) => e.stopPropagation()}
                    className={cn(
                        "flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-2xl transition-[max-width] dark:shadow-[0_10px_40px_rgba(0,0,0,0.8)]",
                        editMode ? "max-w-lg" : "max-w-md",
                        // Phones: a sheet at the bottom, under the thumb.
                        "max-md:max-h-[90dvh] max-md:max-w-none max-md:rounded-b-none max-md:rounded-t-[28px] max-md:border-0",
                    )}
                >
                    {/* Header: which order, for whom, how much */}
                    <div
                        className={cn(
                            "flex shrink-0 items-center justify-between gap-3 border-b border-[var(--card-border)] px-4 py-3.5 max-md:py-4",
                            isReject ? "bg-orange-50 dark:bg-orange-500/10" : "bg-rose-50 dark:bg-rose-500/10",
                        )}
                    >
                        <div className="flex min-w-0 items-center gap-3">
                            <div
                                className={cn(
                                    "grid h-10 w-10 shrink-0 place-items-center rounded-xl",
                                    isReject ? "bg-orange-100 dark:bg-orange-500/20" : "bg-rose-100 dark:bg-rose-500/20",
                                )}
                            >
                                <StageIcon className={cn("h-5 w-5", accentText)} />
                            </div>
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <h3 className="font-bold text-foreground max-md:text-[19px]">{headerTitle}</h3>
                                    <span
                                        title={stageHint}
                                        className={cn(
                                            "inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-semibold max-md:px-2.5 max-md:py-1 max-md:text-[13px]",
                                            isReject
                                                ? "bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300"
                                                : "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300",
                                        )}
                                    >
                                        <Truck className="h-2.5 w-2.5" />
                                        {stageBadge}
                                    </span>
                                </div>
                                {(name || order) && (
                                    <p className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs text-muted max-md:text-[15px]">
                                        {name && <span className="max-w-[12rem] truncate">{name}</span>}
                                        {order && pieces > 0 && (
                                            <>
                                                {name && <span aria-hidden className="opacity-50">·</span>}
                                                <span>{t("orders.card.totalPieces", { count: pieces })}</span>
                                            </>
                                        )}
                                        {order && (
                                            <>
                                                <span aria-hidden className="opacity-50">·</span>
                                                <span className="tabular-nums">{formatIQD(orderListTotal(order))}</span>
                                            </>
                                        )}
                                    </p>
                                )}
                            </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                            {isAdmin && (
                                <button
                                    type="button"
                                    onClick={() => (reasonsPro ? setEditMode((v) => !v) : showUpgrade("orders.pro"))}
                                    title={editMode ? t("orders.cxl.done") : t("orders.cxl.editReasons")}
                                    aria-label={editMode ? t("orders.cxl.finishEditing") : t("orders.cxl.editReasons")}
                                    aria-pressed={editMode}
                                    className={cn(
                                        "relative flex h-8 w-8 items-center justify-center rounded-lg transition-colors max-md:h-11 max-md:w-11 max-md:rounded-full",
                                        editMode
                                            ? isReject
                                                ? "bg-orange-500 text-white"
                                                : "bg-rose-500 text-white"
                                            : cn(accentHover, accentText),
                                    )}
                                >
                                    {editMode ? <Check className="h-4 w-4" /> : <Pencil className="h-3.5 w-3.5" />}
                                    <PlanTabLock feature="orders.pro" className="absolute -bottom-1 -right-1 size-3.5" />
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={handleClose}
                                aria-label={t("common.close")}
                                className={cn("flex h-8 w-8 items-center justify-center rounded-lg transition-colors max-md:h-11 max-md:w-11 max-md:rounded-full", accentHover)}
                            >
                                <X className="h-4 w-4 text-muted" />
                            </button>
                        </div>
                    </div>

                    {/* Reasons: scroll only when the screen is too short for all of them */}
                    <div className="min-h-0 flex-1 overflow-y-auto px-3.5 pb-3 pt-3">
                        {editMode && reasonsPro ? (
                            <ReasonListEditor
                                kind={kind}
                                reasons={allReasons}
                                accent={isReject ? "orange" : "rose"}
                                usage={usage}
                                isFallback={isFallback}
                            />
                        ) : isLoading && activeReasons.length === 0 ? (
                            <div className="space-y-1" aria-hidden>
                                {Array.from({ length: 6 }).map((_, i) => (
                                    <div key={i} className="h-10 animate-pulse rounded-xl bg-[var(--background)]" />
                                ))}
                            </div>
                        ) : activeReasons.length === 0 ? (
                            <div className="py-10 text-center">
                                <p className="text-sm text-muted">{t("orders.cxl.noReasons")}</p>
                                {isAdmin && (
                                    <button
                                        type="button"
                                        onClick={() => setEditMode(true)}
                                        className={cn("mt-2 text-sm font-medium", accentText)}
                                    >
                                        {t("orders.cxl.addReason")}
                                    </button>
                                )}
                            </div>
                        ) : (
                            <>
                                <p className="mb-2 px-1 text-[13px] font-medium text-muted max-md:text-[15px]">{t("orders.cxl.why")}</p>

                                <div className="space-y-1 max-md:space-y-1.5" role="radiogroup" aria-label={t("orders.cxl.why")}>
                                    {activeReasons.map((reason) => {
                                        const isSelected = selectedId === reason.id;
                                        const count = counts[reason.id] ?? 0;
                                        const isTop = reason.id === topReasonId;
                                        const barColor = reasonColorDot(reason.color) ?? "bg-slate-400";
                                        const isOther = reason.requires_note;
                                        return (
                                            <motion.button
                                                type="button"
                                                key={reason.id}
                                                onClick={() => setSelectedId(reason.id)}
                                                whileTap={reduceMotion ? undefined : { scale: 0.99 }}
                                                role="radio"
                                                aria-checked={isSelected}
                                                aria-label={reason.label_ar}
                                                className={cn(
                                                    "flex h-10 w-full items-center gap-2.5 rounded-xl px-3 text-left transition-colors focus:outline-none max-md:h-[54px] max-md:rounded-[18px] max-md:px-4 max-md:text-start focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--card-bg)]",
                                                    isReject ? "focus-visible:ring-orange-400" : "focus-visible:ring-rose-400",
                                                    isSelected
                                                        ? isReject
                                                            ? "bg-orange-50 text-orange-950 ring-2 ring-orange-400 dark:bg-orange-500/15 dark:text-orange-100 dark:ring-orange-500/50"
                                                            : "bg-rose-50 text-rose-950 ring-2 ring-rose-400 dark:bg-rose-500/15 dark:text-rose-100 dark:ring-rose-500/50"
                                                        : isOther
                                                            ? "border border-dashed border-[var(--card-border)] text-foreground hover:bg-[var(--background)]"
                                                            : "bg-[var(--background)] text-foreground hover:bg-gray-100 dark:hover:bg-white/5",
                                                )}
                                            >
                                                <span
                                                    aria-hidden
                                                    className={cn(
                                                        "grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border-[1.5px] transition-colors max-md:h-6 max-md:w-6",
                                                        isSelected
                                                            ? isReject
                                                                ? "border-orange-500 bg-orange-500 text-white"
                                                                : "border-rose-500 bg-rose-500 text-white"
                                                            : "border-gray-300 bg-[var(--card-bg)] dark:border-white/20",
                                                    )}
                                                >
                                                    {isSelected && <Check className="h-2.5 w-2.5 max-md:h-3.5 max-md:w-3.5" strokeWidth={3.5} />}
                                                </span>

                                                <span
                                                    className={cn("min-w-0 flex-1 truncate text-sm font-medium max-md:text-[17px] max-md:font-semibold", isOther && !isSelected && "text-muted")}
                                                    title={reason.label_ar}
                                                >
                                                    {reason.label_ar}
                                                </span>

                                                {isOther ? (
                                                    <MessageSquare className="h-4 w-4 shrink-0 text-muted" aria-hidden />
                                                ) : (
                                                    count > 0 && (
                                                        <span
                                                            className="flex w-20 shrink-0 items-center gap-2"
                                                            title={t("orders.cxl.timesUsed", { count })}
                                                        >
                                                            <span
                                                                className={cn(
                                                                    "w-6 text-right text-[11px] font-semibold tabular-nums max-md:text-end max-md:text-[14px]",
                                                                    isTop || isSelected ? accentText : "text-muted",
                                                                )}
                                                            >
                                                                {count}
                                                            </span>
                                                            <span className="h-1 flex-1 overflow-hidden rounded-full bg-black/5 dark:bg-white/10">
                                                                <span
                                                                    className={cn("block h-full rounded-full", barColor, !isTop && "opacity-60")}
                                                                    style={{ width: `${Math.max(8, (count / maxCount) * 100)}%` }}
                                                                />
                                                            </span>
                                                        </span>
                                                    )
                                                )}
                                            </motion.button>
                                        );
                                    })}
                                </div>

                                {/* Free-text note for "other" */}
                                {needsNote && (
                                    <motion.div
                                        initial={reduceMotion ? false : { opacity: 0, height: 0 }}
                                        animate={{ opacity: 1, height: "auto" }}
                                        className="mt-2"
                                    >
                                        <textarea
                                            value={customReason}
                                            onChange={(e) => setCustomReason(e.target.value)}
                                            placeholder={customPlaceholder}
                                            aria-label={customPlaceholder}
                                            className={cn(
                                                "h-20 w-full resize-none rounded-xl border border-[var(--card-border)] bg-[var(--background)] px-3.5 py-2.5 text-sm focus:border-transparent focus:outline-none focus:ring-2 max-md:h-24 max-md:rounded-[18px] max-md:px-4 max-md:py-3 max-md:text-[16px]",
                                                isReject
                                                    ? "focus:ring-orange-400 dark:focus:ring-orange-500/50"
                                                    : "focus:ring-rose-400 dark:focus:ring-rose-500/50",
                                            )}
                                            autoFocus
                                        />
                                    </motion.div>
                                )}
                            </>
                        )}
                    </div>

                    {/* What confirming does: stock, and the customer's Shield trust */}
                    {!editMode && (stock || selected) && (
                        <div className="mx-3.5 mb-3 shrink-0 overflow-hidden rounded-2xl border border-[var(--card-border)]">
                            <p className="px-3 pt-2 text-[11px] font-bold text-muted max-md:text-[13px]">{t("orders.cxl.fx.title")}</p>
                            {stock && (
                                <div className="flex items-center gap-2.5 px-3 py-2">
                                    <span
                                        aria-hidden
                                        className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[var(--background)] text-muted"
                                    >
                                        <Package className="h-4 w-4" />
                                    </span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block text-[13px] font-medium text-foreground max-md:text-[16px]">
                                            {stock.kind === "release"
                                                ? t("orders.cxl.fx.release", { count: stock.pieces })
                                                : stock.kind === "restock"
                                                    ? t("orders.cxl.fx.restock", { count: stock.pieces })
                                                    : t("orders.cxl.fx.stockSame")}
                                        </span>
                                        <span className="block text-[11.5px] text-muted max-md:text-[14px]">
                                            {stock.kind === "release"
                                                ? t("orders.cxl.fx.releaseSub")
                                                : stock.kind === "restock"
                                                    ? t("orders.cxl.fx.restockSub")
                                                    : stock.why === "not_linked"
                                                        ? t("orders.cxl.fx.stockNotLinked")
                                                        : t("orders.cxl.fx.stockNotHeld")}
                                        </span>
                                    </span>
                                </div>
                            )}
                            {selected && (
                                <label
                                    data-shield-our-fault
                                    className={cn(
                                        "flex items-center gap-2.5 px-3 py-2",
                                        stock && "border-t border-[var(--card-border)]",
                                        showFaultSwitch && "cursor-pointer",
                                    )}
                                >
                                    <span
                                        aria-hidden
                                        className={cn(
                                            "grid h-7 w-7 shrink-0 place-items-center rounded-lg",
                                            trust === "safe" || ourFault
                                                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                                                : "bg-orange-50 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300",
                                        )}
                                    >
                                        {trust === "safe" || ourFault ? (
                                            <ShieldCheck className="h-4 w-4" />
                                        ) : (
                                            <ShieldAlert className="h-4 w-4" />
                                        )}
                                    </span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block text-[13px] font-medium text-foreground max-md:text-[16px]">
                                            {trust === "safe"
                                                ? t("orders.cxl.fx.trustSafe")
                                                : ourFault
                                                    ? t("orders.cxl.fx.trustExcused")
                                                    : trust === "counts"
                                                        ? t("orders.cxl.fx.trustCounts")
                                                        : t("shield.excuse.switch")}
                                        </span>
                                        <span className="block text-[11.5px] text-muted max-md:text-[14px]">
                                            {trust === "safe"
                                                ? t("orders.cxl.fx.trustSafeSub")
                                                : ourFault
                                                    ? t("orders.cxl.fx.trustExcusedSub")
                                                    : trust === "counts"
                                                        ? t("orders.cxl.fx.trustCountsSub")
                                                        : t("shield.excuse.switchHint")}
                                        </span>
                                    </span>
                                    {showFaultSwitch && (
                                        <span className="flex shrink-0 items-center gap-2 text-xs font-semibold text-foreground">
                                            {trust === "counts" && t("orders.cxl.ourFault")}
                                            <Switch
                                                // The knob slides left to right, also inside a right-to-left phone sheet.
                                                dir="ltr"
                                                checked={ourFault}
                                                onCheckedChange={setOurFault}
                                                aria-label={t("shield.excuse.switch")}
                                            />
                                        </span>
                                    )}
                                </label>
                            )}
                        </div>
                    )}

                    {/* Footer */}
                    {!editMode && (
                        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[var(--card-border)] bg-[var(--background)] px-4 py-3 max-md:border-t-0 max-md:bg-[var(--card-bg)] max-md:pb-[max(0.875rem,env(safe-area-inset-bottom))]">
                            <button
                                type="button"
                                onClick={handleClose}
                                className="rounded-xl px-4 py-2.5 text-sm font-medium text-muted transition-colors hover:bg-gray-100 hover:text-foreground dark:hover:bg-white/5 max-md:min-h-[58px] max-md:rounded-[20px] max-md:bg-foreground/[0.06] max-md:px-5 max-md:text-[16px] max-md:font-bold max-md:text-foreground"
                            >
                                {t("orders.cxl.keep")}
                            </button>
                            <button
                                type="button"
                                onClick={handleConfirm}
                                disabled={!canConfirm}
                                className={cn(
                                    "flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors max-md:min-h-[58px] max-md:flex-1 max-md:justify-center max-md:rounded-[20px] max-md:text-[17px] max-md:font-extrabold",
                                    canConfirm
                                        ? isReject
                                            ? "bg-orange-500 text-white shadow-md hover:bg-orange-600 dark:shadow-[0_0_15px_rgba(249,115,22,0.3)]"
                                            : "bg-rose-500 text-white shadow-md hover:bg-rose-600 dark:shadow-[0_0_15px_rgba(244,63,94,0.3)]"
                                        : "cursor-not-allowed bg-gray-200 text-gray-400 dark:bg-white/5 dark:text-[#A1A1A1]",
                                )}
                            >
                                <XCircle className="h-4 w-4 shrink-0" />
                                {confirmButtonText}
                            </button>
                        </div>
                    )}
                </motion.div>
            </motion.div>
        </AnimatePresence>
    );
}
