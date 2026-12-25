"use client";

import { motion, AnimatePresence } from "framer-motion";
import {
    X,
    DollarSign,
    Archive,
    Download,
    Eye,
    EyeOff,
    Loader2,
    AlertTriangle,
    Undo2,
    Trash2,
} from "lucide-react";
import { useState, useCallback, useMemo, useRef, useEffect } from "react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { cn, formatCount, formatIQD, parseWholeNumber } from "@/lib/utils";
import { productWriteErrorKey, undoErrorKey } from "@/lib/product-write-error";

interface BulkActionsBarProps {
    selectedCount: number;
    totalCount?: number;
    selectedProductNames?: string[];
    /** Absent when the user's role may not bulk-change prices. */
    /** alsoWebsite: products with their own website price move to the new price too. */
    onUpdatePrice?: (newPrice: number, opts: { alsoWebsite: boolean }) => Promise<void> | void;
    /**
     * What the new price does to the selection, shown under the input before
     * Apply. belowCostNames: the products that would sell at a loss. leftOut:
     * how many are priced on their own page only.
     */
    describePrice?: (newPrice: number, alsoWebsite: boolean) => { clearsCompareAt: number; keepsStorePrice: number; belowCostNames: string[]; leftOut: number };
    onArchive: () => Promise<void> | void;
    onExport: () => void;
    onShowOnStore?: () => Promise<void> | void;
    onHideFromStore?: () => Promise<void> | void;
    onClearSelection: () => void;
    onUndo?: () => Promise<void> | void;
    /** Opens the delete impact dialog; the page does the delete. */
    onDelete?: () => void;
}

type ConfirmAction = "archive" | null;
type LoadingAction = "price" | "archive" | "show" | "hide" | null;

const UNDO_TIMEOUT = 8000;

export function BulkActionsBar({
    selectedCount,
    totalCount,
    selectedProductNames = [],
    onUpdatePrice,
    describePrice,
    onArchive,
    onExport,
    onShowOnStore,
    onHideFromStore,
    onClearSelection,
    onUndo,
    onDelete,
}: BulkActionsBarProps) {
    const { t, language } = useLanguage();
    const textDir = useTextDir();
    const [showPriceInput, setShowPriceInput] = useState(false);
    const [newPrice, setNewPrice] = useState("");
    // On by default: a new price usually means "charge this everywhere".
    const [alsoWebsite, setAlsoWebsite] = useState(true);
    const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
    const [loadingAction, setLoadingAction] = useState<LoadingAction>(null);
    const [undoState, setUndoState] = useState<{
        action: string;
        timeLeft: number;
    } | null>(null);
    const undoTimerRef = useRef<ReturnType<typeof setInterval>>(undefined);
    const undoTimeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);

    // Clean up timers on unmount
    useEffect(() => {
        return () => {
            if (undoTimerRef.current) clearInterval(undoTimerRef.current);
            if (undoTimeoutRef.current) clearTimeout(undoTimeoutRef.current);
        };
    }, []);

    const startUndoCountdown = useCallback(
        (actionLabel: string) => {
            if (!onUndo) return;

            setUndoState({ action: actionLabel, timeLeft: UNDO_TIMEOUT });

            // Tick the countdown every 100ms for smooth progress
            undoTimerRef.current = setInterval(() => {
                setUndoState((prev) => {
                    if (!prev) return null;
                    const next = prev.timeLeft - 100;
                    if (next <= 0) return null;
                    return { ...prev, timeLeft: next };
                });
            }, 100);

            // Auto-clear after timeout
            undoTimeoutRef.current = setTimeout(() => {
                if (undoTimerRef.current) clearInterval(undoTimerRef.current);
                setUndoState(null);
            }, UNDO_TIMEOUT);
        },
        [onUndo]
    );

    const handleUndo = useCallback(async () => {
        if (undoTimerRef.current) clearInterval(undoTimerRef.current);
        if (undoTimeoutRef.current) clearTimeout(undoTimeoutRef.current);
        setUndoState(null);

        if (onUndo) {
            try {
                await onUndo();
                toast.success(t("products.bulk.undone"));
            } catch (err) {
                toast.error(t(undoErrorKey(err)));
            }
        }
    }, [onUndo, t]);

    const runAction = useCallback(
        async (
            action: LoadingAction,
            fn: () => Promise<void> | void,
            successMsg: string,
            showUndo = false
        ): Promise<boolean> => {
            setLoadingAction(action);
            try {
                await fn();
                // With undo, the undo bar carries the message: one notice, not two.
                if (showUndo && onUndo) startUndoCountdown(successMsg);
                else toast.success(successMsg);
                return true;
            } catch (err) {
                toast.error(t(productWriteErrorKey(err)));
                return false;
            } finally {
                setLoadingAction(null);
            }
        },
        [t, onUndo, startUndoCountdown]
    );

    const priceImpact = useMemo(() => {
        const price = parseWholeNumber(newPrice);
        if (!describePrice || price === null || price <= 0) return null;
        const { clearsCompareAt, keepsStorePrice, belowCostNames, leftOut } = describePrice(price, alsoWebsite);
        const belowCost = belowCostNames.length;
        const parts: string[] = [];
        if (leftOut > 0) parts.push(t("products.bulk.priceLeftOut", { count: leftOut }));
        // Name the products, so the merchant knows which ones before pressing Apply anyway.
        if (belowCost === 1) parts.push(t("products.bulk.priceBelowCostOne", { name: belowCostNames[0] }));
        else if (belowCost > 1) {
            const names = belowCostNames.slice(0, 3).join(language === "ar" ? "، " : ", ");
            parts.push(t("products.bulk.priceBelowCostNamed", { count: belowCost, names: belowCost > 3 ? `${names}…` : names }));
        }
        if (clearsCompareAt === 1) parts.push(t("products.bulk.priceClearsCompareOne"));
        else if (clearsCompareAt > 1) parts.push(t("products.bulk.priceClearsCompare", { count: clearsCompareAt }));
        if (!alsoWebsite && keepsStorePrice === 1) parts.push(t("products.bulk.priceKeepsStoreOne"));
        else if (!alsoWebsite && keepsStorePrice > 1) parts.push(t("products.bulk.priceKeepsStore", { count: keepsStorePrice }));
        return { text: parts.length > 0 ? parts.join(" ") : null, belowCost, keepsStorePrice, leftOut };
    }, [newPrice, describePrice, t, language, alsoWebsite]);

    // A price under cost needs a second, deliberate press ("Apply anyway").
    // Typing a new price asks again.
    const [belowCostPrice, setBelowCostPrice] = useState<string | null>(null);
    const needsBelowCostConfirm = (priceImpact?.belowCost ?? 0) > 0 && belowCostPrice !== newPrice;
    const pricedCount = selectedCount - (priceImpact?.leftOut ?? 0);

    const handlePriceSubmit = useCallback(async () => {
        // Whole IQD only: the price columns reject fractions.
        const price = parseWholeNumber(newPrice);
        if (!onUpdatePrice || price === null || price <= 0 || pricedCount === 0) return;
        if (needsBelowCostConfirm) {
            setBelowCostPrice(newPrice);
            return;
        }

        const ok = await runAction(
            "price",
            () => onUpdatePrice(price, { alsoWebsite }),
            t("products.bulk.priceSuccess", { count: pricedCount }),
            true
        );
        if (!ok) return;
        setShowPriceInput(false);
        setNewPrice("");
    }, [newPrice, onUpdatePrice, pricedCount, runAction, t, needsBelowCostConfirm, alsoWebsite]);

    const handleConfirmArchive = useCallback(async () => {
        setConfirmAction(null);
        const ok = await runAction(
            "archive",
            onArchive,
            t("products.bulk.archiveSuccess", { count: selectedCount }),
            true
        );
        if (ok) onClearSelection();
    }, [onArchive, selectedCount, runAction, t, onClearSelection]);

    const handleShow = useCallback(async () => {
        if (!onShowOnStore) return;
        const ok = await runAction(
            "show",
            onShowOnStore,
            t("products.bulk.showSuccess", { count: selectedCount }),
            true
        );
        if (ok) onClearSelection();
    }, [onShowOnStore, selectedCount, runAction, t, onClearSelection]);

    const handleHide = useCallback(async () => {
        if (!onHideFromStore) return;
        const ok = await runAction(
            "hide",
            onHideFromStore,
            t("products.bulk.hideSuccess", { count: selectedCount }),
            true
        );
        if (ok) onClearSelection();
    }, [onHideFromStore, selectedCount, runAction, t, onClearSelection]);

    const handleExport = useCallback(() => {
        onExport();
        toast.success(
            t("products.bulk.exportSuccess", { count: selectedCount })
        );
    }, [onExport, selectedCount, t]);

    if (selectedCount === 0 && !undoState) return null;

    const isLoading = loadingAction !== null;

    // Build product name preview for confirmation (max 5)
    const previewNames = selectedProductNames.slice(0, 5);
    const moreCount = selectedProductNames.length - 5;

    return (
        <AnimatePresence>
            {/* Undo Snackbar */}
            {undoState && (
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 20 }}
                    className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50"
                >
                    <div className="flex items-center gap-3 px-5 py-3 bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl shadow-2xl">
                        <span className="text-sm text-foreground font-medium">
                            {undoState.action}
                        </span>
                        <button
                            onClick={handleUndo}
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-[var(--pastel-yellow)] text-amber-900 rounded-lg text-xs font-bold hover:opacity-90 transition-colors"
                        >
                            <Undo2 className="w-3.5 h-3.5" />
                            {t("products.bulk.undo")}
                        </button>
                        {/* Countdown bar */}
                        <div className="w-16 h-1.5 bg-[var(--background)] rounded-full overflow-hidden">
                            <motion.div
                                className="h-full bg-amber-400 rounded-full"
                                initial={{ width: "100%" }}
                                animate={{
                                    width: `${(undoState.timeLeft / UNDO_TIMEOUT) * 100}%`,
                                }}
                                transition={{ duration: 0.1, ease: "linear" }}
                            />
                        </div>
                    </div>
                </motion.div>
            )}

            {/* Main Bulk Bar */}
            {selectedCount > 0 && (
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 20 }}
                    className="fixed inset-x-3 bottom-[calc(var(--mobile-nav-height)+var(--safe-area-bottom)+0.75rem)] md:bottom-6 z-50 flex justify-center pointer-events-none"
                >
                    <div className="pointer-events-auto flex flex-wrap items-center justify-start gap-x-3 gap-y-2 w-full max-w-3xl px-4 py-3 sm:px-6 sm:py-4 bg-[var(--ink)] border border-white/25 dark:border-white/40 ring-1 ring-black/10 dark:ring-white/10 rounded-2xl shadow-2xl">
                        {/* Selection Count */}
                        <div className="flex items-center gap-2 pr-4 border-r border-white/20 whitespace-nowrap">
                            <span className="text-white font-bold text-lg">
                                {selectedCount}
                            </span>
                            <span className="text-white/70 text-sm">
                                {t("products.bulk.selected")}
                                {/* A real space: a margin sits on the wrong side once Arabic text is reordered. */}
                                {totalCount ? " " : null}
                                {totalCount ? (
                                    <span className="text-white/40">
                                        {t("products.bulk.totalProducts", { count: totalCount })}
                                    </span>
                                ) : null}
                            </span>
                        </div>

                        {/* Confirmation overlay for archive */}
                        {confirmAction === "archive" ? (
                            <div className="flex items-center gap-3">
                                <div className="flex items-center gap-2">
                                    <AlertTriangle className="w-4 h-4 text-amber-400" />
                                    <div className="text-sm">
                                        <p className="text-white font-medium">
                                            {t("products.bulk.confirmArchive", { count: selectedCount })}
                                        </p>
                                        <p className="text-white/50 text-xs">
                                            {t("products.bulk.confirmArchiveDesc")}
                                        </p>
                                        {previewNames.length > 0 && (
                                            <p className="text-white/40 text-xs mt-0.5 truncate max-w-[300px]">
                                                {previewNames.join(", ")}
                                                {moreCount > 0 &&
                                                    ` ${t("products.bulk.andMore", { count: moreCount })}`}
                                            </p>
                                        )}
                                    </div>
                                </div>
                                <button
                                    onClick={handleConfirmArchive}
                                    disabled={isLoading}
                                    className="flex items-center gap-1.5 px-4 py-2 text-white rounded-lg text-sm font-medium transition-colors disabled:opacity-50 bg-amber-500 hover:bg-amber-600"
                                >
                                    {loadingAction === "archive" ? (
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                        <Archive className="w-4 h-4" />
                                    )}
                                    {t("products.bulk.confirm")}
                                </button>
                                <button
                                    onClick={() => setConfirmAction(null)}
                                    disabled={isLoading}
                                    className="px-3 py-2 text-white/70 hover:text-white text-sm transition-colors disabled:opacity-50"
                                >
                                    {t("products.bulk.cancel")}
                                </button>
                            </div>
                        ) : showPriceInput ? (
                            /* Price input: takes the rest of the row, so the count never sits alone. */
                            <div className="flex flex-1 min-w-[16rem] flex-wrap items-center gap-2">
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    value={newPrice}
                                    onChange={(e) => setNewPrice(e.target.value)}
                                    // Separators on leaving the field, like every other price;
                                    // formatting while typing would move the caret.
                                    onBlur={() => {
                                        const n = parseWholeNumber(newPrice);
                                        if (n !== null) setNewPrice(formatCount(n));
                                    }}
                                    placeholder={t("products.bulk.newPrice")}
                                    autoFocus
                                    onKeyDown={(e) =>
                                        e.key === "Enter" && handlePriceSubmit()
                                    }
                                    className="w-32 px-3 py-2 bg-white/10 border border-white/20 rounded-lg text-white placeholder:text-white/50 text-sm focus:outline-none focus:ring-2 focus:ring-white/30"
                                />
                                <button
                                    onClick={handlePriceSubmit}
                                    disabled={isLoading || pricedCount === 0}
                                    className={cn(
                                        "flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50",
                                        belowCostPrice === newPrice && (priceImpact?.belowCost ?? 0) > 0
                                            ? "bg-amber-400 text-neutral-900 hover:bg-amber-300"
                                            : "bg-white text-neutral-900 hover:bg-white/90",
                                    )}
                                >
                                    {loadingAction === "price" ? (
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : null}
                                    {belowCostPrice === newPrice && (priceImpact?.belowCost ?? 0) > 0
                                        ? t("products.bulk.applyAnyway")
                                        : t("products.bulk.apply")}
                                </button>
                                <button
                                    onClick={() => {
                                        setShowPriceInput(false);
                                        setNewPrice("");
                                    }}
                                    aria-label={t("products.bulk.cancel")}
                                    className="p-2 hover:bg-white/10 rounded-lg transition-colors"
                                >
                                    <X className="w-4 h-4 text-white/70" />
                                </button>
                                {(priceImpact?.keepsStorePrice ?? 0) > 0 && (
                                    <label className="basis-full flex items-center gap-2 text-xs text-white/80 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={alsoWebsite}
                                            onChange={(e) => setAlsoWebsite(e.target.checked)}
                                            className="w-3.5 h-3.5 rounded"
                                        />
                                        <span dir={textDir}>
                                            {t("products.bulk.alsoWebsite", {
                                                count: priceImpact?.keepsStorePrice ?? 0,
                                                price: formatIQD(parseWholeNumber(newPrice) ?? 0),
                                            })}
                                        </span>
                                    </label>
                                )}
                                {priceImpact?.text && (
                                    <p dir={textDir} className={cn("basis-full text-left text-xs", priceImpact.belowCost > 0 ? "text-amber-300" : "text-white/70")}>
                                        {priceImpact.text}
                                        {belowCostPrice === newPrice && priceImpact.belowCost > 0 && ` ${t("products.bulk.belowCostConfirm")}`}
                                    </p>
                                )}
                            </div>
                        ) : (
                            /* Action buttons */
                            <>
                                {onUpdatePrice && (
                                <button
                                    aria-label={t("products.bulk.updatePrice")}
                                    onClick={() => setShowPriceInput(true)}
                                    disabled={isLoading}
                                    className="flex items-center gap-2 px-4 py-2 bg-white/10 text-white rounded-lg text-sm font-medium hover:bg-white/20 transition-colors disabled:opacity-50"
                                >
                                    <DollarSign className="w-4 h-4" />
                                    <span className="hidden sm:inline">
                                        {t("products.bulk.updatePrice")}
                                    </span>
                                </button>
                                )}

                                <button
                                    aria-label={t("products.bulk.archive")}
                                    onClick={() => setConfirmAction("archive")}
                                    disabled={isLoading}
                                    className="flex items-center gap-2 px-4 py-2 bg-white/10 text-white rounded-lg text-sm font-medium hover:bg-white/20 transition-colors disabled:opacity-50"
                                >
                                    {loadingAction === "archive" ? (
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                        <Archive className="w-4 h-4" />
                                    )}
                                    <span className="hidden sm:inline">
                                        {t("products.bulk.archive")}
                                    </span>
                                </button>

                                <button
                                    aria-label={t("products.bulk.export")}
                                    onClick={handleExport}
                                    disabled={isLoading}
                                    className="flex items-center gap-2 px-4 py-2 bg-white/10 text-white rounded-lg text-sm font-medium hover:bg-white/20 transition-colors disabled:opacity-50"
                                >
                                    <Download className="w-4 h-4" />
                                    <span className="hidden sm:inline">
                                        {t("products.bulk.export")}
                                    </span>
                                </button>

                                {onShowOnStore && (
                                    <button
                                    aria-label={t("products.bulk.show")}
                                        onClick={handleShow}
                                        disabled={isLoading}
                                        className="flex items-center gap-2 px-4 py-2 bg-white/10 text-white rounded-lg text-sm font-medium hover:bg-white/20 transition-colors disabled:opacity-50"
                                    >
                                        {loadingAction === "show" ? (
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                        ) : (
                                            <Eye className="w-4 h-4" />
                                        )}
                                        <span className="hidden sm:inline">
                                            {t("products.bulk.show")}
                                        </span>
                                    </button>
                                )}

                                {onHideFromStore && (
                                    <button
                                    aria-label={t("products.bulk.hide")}
                                        onClick={handleHide}
                                        disabled={isLoading}
                                        className="flex items-center gap-2 px-4 py-2 bg-white/10 text-white rounded-lg text-sm font-medium hover:bg-white/20 transition-colors disabled:opacity-50"
                                    >
                                        {loadingAction === "hide" ? (
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                        ) : (
                                            <EyeOff className="w-4 h-4" />
                                        )}
                                        <span className="hidden sm:inline">
                                            {t("products.bulk.hide")}
                                        </span>
                                    </button>
                                )}

                                {onDelete && (
                                    <button
                                    aria-label={t("products.bulk.delete")}
                                        onClick={onDelete}
                                        disabled={isLoading}
                                        className="flex items-center gap-2 px-4 py-2 bg-rose-500/20 text-rose-200 rounded-lg text-sm font-medium hover:bg-rose-500/30 transition-colors disabled:opacity-50"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                        <span className="hidden sm:inline">
                                            {t("products.bulk.delete")}
                                        </span>
                                    </button>
                                )}

                                {/* Clear Selection */}
                                <button
                                    onClick={onClearSelection}
                                    aria-label={t("products.bulk.cancel")}
                                    className="p-2 hover:bg-white/10 rounded-lg transition-colors ml-2"
                                >
                                    <X className="w-5 h-5 text-white/70" />
                                </button>
                            </>
                        )}
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}
