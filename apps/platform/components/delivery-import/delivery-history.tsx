"use client";

import { useState } from "react";
import {
    Truck,
    CheckCircle,
    Clock,
    XCircle,
    Loader2,
    FileText,
    ChevronDown,
    ChevronRight,
    RotateCcw,
} from "lucide-react";
import { cn, formatIQD } from "@/lib/utils";
import { useErrorText } from "@/hooks/use-error-text";
import { useLanguage } from "@/hooks/use-language";
import { formatBaghdadDate } from "@/lib/customer-format";
import { formatTime } from "@/lib/order-format-utils";
import { useDeliveryHistory } from "@/hooks/use-delivery-history";
import type { DeliveryImport } from "@/types/delivery-import";

export function DeliveryHistory() {
    const { t, language } = useLanguage();
    const { imports, isLoading, error, completeImport, rollbackImport } = useDeliveryHistory();
    const readable = useErrorText();
    const [expandedId, setExpandedId] = useState<string | null>(null);
    const [completingId, setCompletingId] = useState<string | null>(null);
    const [rollingBackId, setRollingBackId] = useState<string | null>(null);
    const [confirmUndoId, setConfirmUndoId] = useState<string | null>(null);
    const [actualAmount, setActualAmount] = useState("");

    const handleComplete = async (imp: DeliveryImport) => {
        const amount = actualAmount ? parseFloat(actualAmount) : imp.total_amount;
        setCompletingId(imp.id);
        await completeImport(imp.id, amount);
        setCompletingId(null);
        setActualAmount("");
        setExpandedId(null);
    };

    const handleRollback = async (imp: DeliveryImport) => {
        setConfirmUndoId(null);
        setRollingBackId(imp.id);
        await rollbackImport(imp.id);
        setRollingBackId(null);
        setExpandedId(null);
    };

    const statusBadge = (status: string) => {
        switch (status) {
            case "confirmed":
                return (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900/20 dark:text-blue-400">
                        <CheckCircle className="w-3 h-3" />
                        {t("deliveryImport.status.confirmed")}
                    </span>
                );
            case "completed":
                return (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-400">
                        <CheckCircle className="w-3 h-3" />
                        {t("deliveryImport.status.completed")}
                    </span>
                );
            case "pending":
                return (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/20 dark:text-amber-400">
                        <Clock className="w-3 h-3" />
                        {t("deliveryImport.status.pending")}
                    </span>
                );
            case "cancelled":
                return (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold rounded-full bg-rose-100 text-rose-700 dark:bg-rose-900/20 dark:text-rose-400">
                        <XCircle className="w-3 h-3" />
                        {t("deliveryImport.status.cancelled")}
                    </span>
                );
            default:
                return (
                    <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-muted-foreground">
                        {status}
                    </span>
                );
        }
    };

    if (isLoading) {
        return (
            <div className="flex items-center justify-center py-16">
                <Loader2 className="w-8 h-8 text-teal-600 animate-spin" />
            </div>
        );
    }

    if (error) {
        return (
            <div className="text-center py-16 text-muted">
                <XCircle className="w-12 h-12 mx-auto mb-3 text-rose-400" />
                <p>{readable(error)}</p>
            </div>
        );
    }

    if (imports.length === 0) {
        return (
            <div className="text-center py-16 text-muted">
                <Truck className="w-12 h-12 mx-auto mb-3 text-gray-300" />
                <p className="text-lg font-medium">{t("deliveryImport.history.empty")}</p>
                <p className="text-sm mt-1">
                    {t("deliveryImport.history.emptyHint")}
                </p>
            </div>
        );
    }

    return (
        <div className="space-y-3">
            {imports.map((imp) => {
                const isExpanded = expandedId === imp.id;
                const isCompleting = completingId === imp.id;

                return (
                    <div
                        key={imp.id}
                        className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-xl overflow-hidden"
                    >
                        {/* Header row */}
                        <div
                            onClick={() => setExpandedId(isExpanded ? null : imp.id)}
                            className="flex items-center gap-4 p-4 cursor-pointer hover:bg-[var(--background)] transition-colors"
                        >
                            <div className="flex items-center gap-1 text-muted">
                                {isExpanded ? (
                                    <ChevronDown className="w-4 h-4" />
                                ) : (
                                    <ChevronRight className="w-4 h-4" />
                                )}
                            </div>

                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                    <FileText className="w-4 h-4 text-teal-600" />
                                    <span className="font-semibold text-foreground">
                                        {t("deliveryImport.history.receipt", { receipt: imp.receipt_number })}
                                    </span>
                                    {statusBadge(imp.status)}
                                </div>
                                <p className="text-xs text-muted mt-1">
                                    {formatBaghdadDate(imp.created_at, language)} &middot;{" "}
                                    {imp.pdf_filename || "—"}
                                </p>
                            </div>

                            <div className="flex items-center gap-6 text-sm">
                                <div className="text-center">
                                    <p className="font-bold text-foreground">
                                        {imp.total_orders}
                                    </p>
                                    <p className="text-[10px] text-muted">{t("deliveryImport.history.total")}</p>
                                </div>
                                <div className="text-center">
                                    <p className="font-bold text-emerald-600">
                                        {imp.processed_count}
                                    </p>
                                    <p className="text-[10px] text-muted">{t("deliveryImport.delivered")}</p>
                                </div>
                                <div className="text-center">
                                    <p className="font-bold text-amber-600">
                                        {imp.skipped_count}
                                    </p>
                                    <p className="text-[10px] text-muted">{t("deliveryImport.skipped")}</p>
                                </div>
                                {imp.failed_count > 0 && (
                                    <div className="text-center">
                                        <p className="font-bold text-rose-600">
                                            {imp.failed_count}
                                        </p>
                                        <p className="text-[10px] text-muted">{t("deliveryImport.failed")}</p>
                                    </div>
                                )}
                                <div className="text-right min-w-[100px]">
                                    <p className="font-bold text-foreground">
                                        {formatIQD(imp.total_amount)}
                                    </p>
                                    <p className="text-[10px] text-muted">{t("deliveryImport.history.netAmount")}</p>
                                </div>
                            </div>
                        </div>

                        {/* Expanded details */}
                        {isExpanded && (
                            <div className="border-t border-[var(--card-border)] p-4 bg-[var(--background)]">
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm mb-4">
                                    <div>
                                        <p className="text-xs text-muted">{t("deliveryImport.field.paymentDate")}</p>
                                        <p className="font-medium text-foreground">
                                            {imp.payment_date}
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-xs text-muted">{t("deliveryImport.field.agent")}</p>
                                        <p className="font-medium text-foreground">
                                            {imp.receiving_agent || "—"}
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-xs text-muted">{t("deliveryImport.history.confirmedAt")}</p>
                                        <p className="font-medium text-foreground">
                                            {imp.confirmed_at
                                                ? `${formatBaghdadDate(imp.confirmed_at, language)} ${formatTime(imp.confirmed_at, language)}`
                                                : "—"}
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-xs text-muted">{t("deliveryImport.history.actualReceived")}</p>
                                        <p className="font-medium text-foreground">
                                            {imp.actual_amount_received != null
                                                ? formatIQD(imp.actual_amount_received)
                                                : "—"}
                                        </p>
                                    </div>
                                </div>

                                {/* Complete action */}
                                {imp.status === "confirmed" && (
                                    <div className="flex items-center gap-3 pt-3 border-t border-[var(--card-border)]">
                                        <div className="flex-1">
                                            <label className="text-xs text-muted block mb-1">
                                                {t("deliveryImport.history.actualAmountLabel")}
                                            </label>
                                            <input
                                                type="number"
                                                value={actualAmount}
                                                onChange={(e) => setActualAmount(e.target.value)}
                                                placeholder={imp.total_amount.toString()}
                                                className="w-full px-3 py-2 bg-[var(--card-bg)] border border-[var(--card-border)] rounded-lg text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-teal-500"
                                                onClick={(e) => e.stopPropagation()}
                                            />
                                        </div>
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                handleComplete(imp);
                                            }}
                                            disabled={isCompleting}
                                            className={cn(
                                                "flex items-center gap-2 px-4 py-2 rounded-xl font-medium text-sm transition-all mt-5",
                                                "bg-gradient-to-r from-emerald-500 to-green-600 text-white hover:opacity-90 shadow-lg shadow-emerald-500/20",
                                                isCompleting && "opacity-60 cursor-not-allowed"
                                            )}
                                        >
                                            {isCompleting ? (
                                                <Loader2 className="w-4 h-4 animate-spin" />
                                            ) : (
                                                <CheckCircle className="w-4 h-4" />
                                            )}
                                            {t("deliveryImport.history.markCompleted")}
                                        </button>
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setConfirmUndoId(imp.id);
                                            }}
                                            disabled={rollingBackId === imp.id}
                                            className={cn(
                                                "flex items-center gap-2 px-4 py-2 rounded-xl font-medium text-sm transition-all mt-5 border border-rose-300 text-rose-700 hover:bg-rose-50",
                                                rollingBackId === imp.id && "opacity-60 cursor-not-allowed"
                                            )}
                                        >
                                            {rollingBackId === imp.id ? (
                                                <Loader2 className="w-4 h-4 animate-spin" />
                                            ) : (
                                                <RotateCcw className="w-4 h-4" />
                                            )}
                                            {t("deliveryImport.history.undo")}
                                        </button>
                                    </div>
                                )}

                                {imp.status === "confirmed" && confirmUndoId === imp.id && (
                                    <div
                                        role="alertdialog"
                                        aria-label={t("deliveryImport.history.undoLabel", { receipt: imp.receipt_number })}
                                        className="mt-3 p-3 rounded-xl border border-rose-300 text-sm text-foreground space-y-3"
                                    >
                                        <p>
                                            {t("deliveryImport.history.undoBody", { receipt: imp.receipt_number, count: imp.processed_count })}
                                        </p>
                                        <div className="flex justify-end gap-2">
                                            <button
                                                onClick={() => setConfirmUndoId(null)}
                                                className="px-3 py-1.5 rounded-lg border border-[var(--card-border)] hover:bg-[var(--card-bg)]"
                                            >
                                                {t("deliveryImport.history.keep")}
                                            </button>
                                            <button
                                                onClick={() => handleRollback(imp)}
                                                className="px-3 py-1.5 rounded-lg bg-rose-600 text-white hover:bg-rose-700"
                                            >
                                                {t("deliveryImport.history.undo")}
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
}
