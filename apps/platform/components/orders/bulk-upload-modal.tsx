"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@scheniders/ui/dialog";
import { Input } from "@scheniders/ui/input";
import {
    Upload,
    Check,
    Loader2,
    Sparkles,
    AlertCircle,
    AlertTriangle,
    Trash2,
    Package,
} from "lucide-react";
import { cn, formatIQD } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useObjectUrls } from "@/hooks/use-object-urls";
import { toast } from "@/hooks/use-toast";
import { authedFetch } from "@/lib/authed-fetch";
import { GEMINI_REFUSAL_MESSAGE_KEY, geminiRefusalCode } from "@/lib/gemini-refusal";
import { calculateTotal } from "@/lib/order-utils";
import { orderItemLabel } from "@/lib/orders/item-label";
import { ScreenshotOrderSchema } from "@/lib/orders/screenshot-order";
import { planLimitOf } from "@/lib/plan-limit-reply";
import { useAuth } from "@/components/auth/auth-provider";
import { planAllowanceKey } from "@/hooks/use-plan-allowance";
import { useUpgradeStore } from "@/store/use-upgrade-store";
import type { CreateOrderInput, CreateOrderResult } from "@/types/order";
import { GovernorateOptions } from "./governorate-options";
import { bulkOrderInput, bulkRowGaps, bulkRowRead, bulkRowWarnings, isBulkRowReady, newBulkRow, type BulkRow } from "./bulk-upload-rows";

/** The fields the merchant can correct on a row. */
type BulkRowField = "customer_name" | "phone" | "secondary_phone" | "city" | "address" | "notes";

interface BulkUploadModalProps {
    open: boolean;
    onClose: () => void;
    /** Creates one order, as New Order does. */
    onCreate: (order: CreateOrderInput) => Promise<CreateOrderResult>;
}

/**
 * Many chat screenshots at once: each is read like New Order's screenshot
 * (the customer, and the store's products the chat names), the merchant
 * corrects the rows, and Create makes an order of every row that lacks
 * nothing. A row with a gap (what New Order asks of a delivery order: a name,
 * an Iraqi mobile, the governorate, the address, a product of the store) says
 * so in red and stays, as does one whose order failed. A second number that
 * is not a mobile is said in amber and does not stop the order.
 */
export function BulkUploadModal({ open, onClose, onCreate }: BulkUploadModalProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const [rows, setRows] = useState<BulkRow[]>([]);
    const [isProcessing, setIsProcessing] = useState(false);
    const [isCreating, setIsCreating] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    const showUpgrade = useUpgradeStore((s) => s.show);
    const previews = useObjectUrls();

    const updateRow = (id: string, change: (row: BulkRow) => BulkRow) => {
        setRows(prev => prev.map(row => row.id === id ? change(row) : row));
    };

    const handleFileSelect = async (files: FileList | null) => {
        if (!files || files.length === 0) return;
        const picked = Array.from(files);
        const added = picked.map((file, index) => newBulkRow(`${Date.now()}-${index}`, previews.create(file), crypto.randomUUID()));
        setRows(prev => [...prev, ...added]);

        // One screenshot at a time: each is a billed read, capped per store.
        setIsProcessing(true);
        for (let index = 0; index < picked.length; index++) {
            const file = picked[index];
            const rowId = added[index].id;
            updateRow(rowId, row => ({ ...row, status: "processing" }));
            try {
                const body = new FormData();
                body.append("image", file);
                const response = await authedFetch("/api/orders/analyze-image", { method: "POST", body });
                const result: { success?: boolean; data?: unknown; error?: string } = await response.json();
                // Start's month of photo reads is used up: this photo and the
                // ones after it wait, and the upgrade moment opens once.
                const limit = planLimitOf(result);
                if (limit) {
                    const error = t("gate.orders.screenshots.usedUp", { limit: limit.limit });
                    const waiting = new Set(added.slice(index).map((row) => row.id));
                    setRows(prev => prev.map(row => waiting.has(row.id) ? { ...row, status: "error", error } : row));
                    showUpgrade(limit.feature);
                    break;
                }
                const parsed = result.success ? ScreenshotOrderSchema.safeParse(result.data) : null;
                if (parsed?.success) {
                    updateRow(rowId, row => bulkRowRead(row, parsed.data));
                } else {
                    const refused = geminiRefusalCode(result);
                    const error = refused ? t(GEMINI_REFUSAL_MESSAGE_KEY[refused]) : result.error || t("orders.bulk.analyzeFailed");
                    updateRow(rowId, row => ({ ...row, status: "error", error }));
                }
            } catch {
                updateRow(rowId, row => ({ ...row, status: "error", error: t("orders.bulk.connectionError") }));
            }
        }
        setIsProcessing(false);
        void queryClient.invalidateQueries({ queryKey: planAllowanceKey(tenantId, "screenshot_reads") });
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
        handleFileSelect(e.dataTransfer.files);
    };

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(true);
    };

    const handleDragLeave = () => {
        setIsDragging(false);
    };

    const handleRemoveItem = (id: string) => {
        const removed = rows.find(row => row.id === id);
        if (removed) previews.release(removed.image);
        setRows(prev => prev.filter(row => row.id !== id));
    };

    const handleUpdateField = (id: string, field: BulkRowField, value: string) => {
        // A corrected row is tried afresh, so the last failure no longer applies.
        updateRow(id, row => ({ ...row, [field]: value, ...(row.status === "success" ? { error: undefined } : {}) }));
    };

    const ready = rows.filter(row => isBulkRowReady(row, bulkRowGaps(t, row)));

    const handleBulkCreate = async () => {
        if (ready.length === 0) {
            toast.warning(t("orders.bulkUpload.noValidRows"));
            return;
        }

        setIsCreating(true);
        const made = new Set<string>();
        const failed = new Map<string, string>();
        for (const row of ready) {
            try {
                const result = await onCreate(bulkOrderInput(row));
                if (result.success) made.add(row.id);
                else failed.set(row.id, result.error || t("orders.create.errGeneric"));
            } catch {
                failed.set(row.id, t("orders.create.errUnexpected"));
            }
        }
        setIsCreating(false);
        // The previews of the orders made are not shown again.
        ready.filter(row => made.has(row.id)).forEach(row => previews.release(row.image));
        setRows(prev => prev
            .filter(row => !made.has(row.id))
            .map(row => {
                const error = failed.get(row.id);
                return error ? { ...row, error } : row;
            }));

        if (failed.size === 0) {
            toast.success(t("orders.create.bulkDone", { count: made.size }));
        } else if (made.size > 0) {
            toast.warning(t("orders.create.bulkPartial", { ok: made.size, failed: failed.size }));
        } else {
            toast.error(t("orders.create.bulkFailed", { count: failed.size }));
        }
        // Rows that still need the merchant stay open in front of them.
        if (made.size === rows.length) onClose();
    };

    const successCount = rows.filter(row => row.status === "success").length;
    const errorCount = rows.filter(row => row.status === "error").length;
    const processingCount = rows.filter(row => row.status === "processing").length;

    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent className="max-w-6xl max-h-[90vh] bg-white border border-[var(--card-border)] !rounded-2xl overflow-hidden p-0">
                {/* Header */}
                <DialogHeader className="px-6 py-4 border-b border-[var(--card-border)] bg-gradient-to-r from-purple-50 to-pink-50">
                    <DialogTitle className="flex items-center justify-between text-foreground">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center shadow-md">
                                <Sparkles className="h-5 w-5 text-white" />
                            </div>
                            <div>
                                <span className="text-xl font-bold">{t("orders.bulk.title")}</span>
                                <p className="text-xs font-normal text-muted mt-0.5">{t("orders.bulk.subtitle")}</p>
                            </div>
                        </div>
                        {rows.length > 0 && (
                            <div className="flex items-center gap-2 text-sm">
                                <div className="px-3 py-1 bg-green-100 text-green-700 rounded-full font-medium">
                                    ✓ {successCount}
                                </div>
                                {errorCount > 0 && (
                                    <div className="px-3 py-1 bg-red-100 text-red-700 rounded-full font-medium">
                                        ✗ {errorCount}
                                    </div>
                                )}
                                {processingCount > 0 && (
                                    <div className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full font-medium">
                                        ⟳ {processingCount}
                                    </div>
                                )}
                            </div>
                        )}
                    </DialogTitle>
                </DialogHeader>

                <div className="flex flex-col h-full">
                    {/* Outside the drop area so «إضافة المزيد» reaches it once rows are showing. */}
                    <input
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={(e) => {
                            handleFileSelect(e.target.files);
                            // The same screenshot can be picked again after its row is removed.
                            e.target.value = "";
                        }}
                        className="hidden"
                        id="bulk-image-upload"
                        disabled={isCreating}
                    />

                    {/* Upload Area */}
                    {rows.length === 0 && (
                        <div className="p-8">
                            <label
                                htmlFor="bulk-image-upload"
                                onDrop={handleDrop}
                                onDragOver={handleDragOver}
                                onDragLeave={handleDragLeave}
                                className={cn(
                                    "flex flex-col items-center justify-center gap-4 p-16 rounded-2xl border-2 border-dashed cursor-pointer transition-all",
                                    isDragging
                                        ? "border-purple-500 bg-purple-50 scale-105"
                                        : "border-gray-300 hover:border-purple-400 hover:bg-purple-50/30"
                                )}
                            >
                                <div className="w-20 h-20 rounded-full bg-gradient-to-br from-purple-100 to-pink-100 flex items-center justify-center">
                                    <Upload className="h-10 w-10 text-purple-600" />
                                </div>
                                <div className="text-center">
                                    <p className="text-lg font-bold text-gray-800 dark:text-foreground mb-2">
                                        {t("orders.bulk.dropHere")}
                                    </p>
                                    <p className="text-sm text-gray-500">
                                        {t("orders.bulk.dropHint")}
                                    </p>
                                </div>
                            </label>
                        </div>
                    )}

                    {/* Data Review Grid */}
                    {rows.length > 0 && (
                        <>
                            <div className="flex-1 overflow-y-auto p-6">
                                <div className="grid grid-cols-1 gap-4">
                                    {rows.map((item) => {
                                        const read = item.status === "success";
                                        const gaps = read ? bulkRowGaps(t, item) : {};
                                        const warnings = read ? bulkRowWarnings(t, item) : {};
                                        const locked = item.status === "processing" || isCreating;
                                        return (
                                        <div
                                            key={item.id}
                                            className={cn(
                                                "relative flex gap-4 p-4 rounded-xl border-2 transition-all",
                                                item.status === 'success' && "border-green-200 bg-green-50/50",
                                                item.status === 'error' && "border-red-200 bg-red-50/50",
                                                item.status === 'processing' && "border-blue-200 bg-blue-50/50 animate-pulse",
                                                item.status === 'pending' && "border-gray-200 bg-gray-50/50 dark:border-white/10 dark:bg-white/5"
                                            )}
                                        >
                                            {/* Image Preview */}
                                            <div className="relative w-24 h-24 rounded-lg overflow-hidden border-2 border-gray-200 dark:border-white/10 shrink-0">
                                                <img src={item.image} alt="Preview" className="w-full h-full object-cover" />
                                                {item.status === 'processing' && (
                                                    <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                                                        <Loader2 className="h-6 w-6 text-white animate-spin" />
                                                    </div>
                                                )}
                                                {item.status === 'success' && (
                                                    <div className="absolute top-1 right-1 w-6 h-6 bg-green-500 rounded-full flex items-center justify-center">
                                                        <Check className="h-4 w-4 text-white" />
                                                    </div>
                                                )}
                                                {item.status === 'error' && (
                                                    <div className="absolute top-1 right-1 w-6 h-6 bg-red-500 rounded-full flex items-center justify-center">
                                                        <AlertCircle className="h-4 w-4 text-white" />
                                                    </div>
                                                )}
                                            </div>

                                            {/* Extracted Data Fields */}
                                            <div className="flex-1 grid grid-cols-2 md:grid-cols-3 gap-2">
                                                <Input
                                                    value={item.customer_name}
                                                    onChange={(e) => handleUpdateField(item.id, 'customer_name', e.target.value)}
                                                    placeholder={t("orders.bulk.customerName")}
                                                    className={cn("h-9 text-sm", gaps.customer_name && "border-red-400")}
                                                    aria-invalid={gaps.customer_name ? true : undefined}
                                                    disabled={locked}
                                                />
                                                <Input
                                                    value={item.phone}
                                                    onChange={(e) => handleUpdateField(item.id, 'phone', e.target.value)}
                                                    placeholder="07XX XXX XXXX"
                                                    className={cn("h-9 text-sm font-mono", gaps.phone && "border-red-400")}
                                                    aria-invalid={gaps.phone ? true : undefined}
                                                    dir="ltr"
                                                    disabled={locked}
                                                />
                                                <Input
                                                    value={item.secondary_phone}
                                                    onChange={(e) => handleUpdateField(item.id, 'secondary_phone', e.target.value)}
                                                    placeholder={t("orders.create.secondPhone")}
                                                    className={cn("h-9 text-sm font-mono", warnings.secondary_phone && "border-amber-400")}
                                                    dir="ltr"
                                                    disabled={locked}
                                                />
                                                {/* New Order's governorate list, so every order made has a governorate a courier knows. */}
                                                <select
                                                    value={item.city}
                                                    onChange={(e) => handleUpdateField(item.id, 'city', e.target.value)}
                                                    aria-label={t("orders.bulk.governorate")}
                                                    aria-invalid={gaps.city ? true : undefined}
                                                    className={cn(
                                                        "h-9 w-full rounded-xl border-2 border-white/10 bg-white/5 px-3 text-sm text-foreground transition-all focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500 disabled:cursor-not-allowed disabled:opacity-50",
                                                        !item.city && "text-muted-foreground",
                                                        gaps.city && "border-red-400"
                                                    )}
                                                    disabled={locked}
                                                >
                                                    <option value="" disabled>{t("orders.create.pickGovernorate")}</option>
                                                    <GovernorateOptions />
                                                </select>
                                                <Input
                                                    value={item.address}
                                                    onChange={(e) => handleUpdateField(item.id, 'address', e.target.value)}
                                                    placeholder={t("orders.bulk.address")}
                                                    className={cn("h-9 text-sm col-span-2", gaps.address && "border-red-400")}
                                                    aria-invalid={gaps.address ? true : undefined}
                                                    disabled={locked}
                                                />
                                                <Input
                                                    value={item.notes}
                                                    onChange={(e) => handleUpdateField(item.id, 'notes', e.target.value)}
                                                    placeholder={t("orders.create.orderNotes")}
                                                    className="h-9 text-sm col-span-full"
                                                    disabled={locked}
                                                />
                                                {item.lines.length > 0 && (
                                                    <div className="col-span-full flex flex-wrap items-center gap-1.5">
                                                        {item.lines.map((line) => (
                                                            <span
                                                                key={`${line.product_id}:${line.variant_id ?? ""}`}
                                                                className="px-2 py-0.5 text-xs font-medium text-gray-700 bg-white border border-gray-200 rounded-md dark:border-white/10"
                                                            >
                                                                {orderItemLabel(line)} ×{line.quantity}
                                                            </span>
                                                        ))}
                                                        <span className="text-xs font-mono font-semibold text-green-700">
                                                            {formatIQD(calculateTotal(item.lines))}
                                                        </span>
                                                    </div>
                                                )}
                                                {/* Red: the order is not made until it is fixed. */}
                                                {Object.entries(gaps).map(([field, gap]) => (
                                                    <div key={field} className="col-span-full flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400">
                                                        <AlertCircle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                                                        <span dir={textDir}>{gap}</span>
                                                    </div>
                                                ))}
                                                {/* Amber: worth a look, the order is still made. */}
                                                {Object.entries(warnings).map(([field, warning]) => (
                                                    <div key={field} className="col-span-full flex items-center gap-1.5 text-xs text-[#8A4B00] dark:text-amber-300">
                                                        <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                                                        <span dir={textDir}>{warning}</span>
                                                    </div>
                                                ))}
                                                {item.error && (
                                                    <div className="col-span-full text-xs text-red-600 bg-red-50 px-2 py-1 rounded">
                                                        {item.error}
                                                    </div>
                                                )}
                                            </div>

                                            {/* Remove Button */}
                                            <button
                                                onClick={() => handleRemoveItem(item.id)}
                                                className="absolute top-2 left-2 w-7 h-7 rounded-full bg-red-500 hover:bg-red-600 text-white flex items-center justify-center transition-all shadow-md"
                                                disabled={locked}
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </button>
                                        </div>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Footer Actions */}
                            <div className="border-t border-[var(--card-border)] bg-[var(--background)] px-6 py-4 flex items-center justify-between gap-4">
                                <label htmlFor="bulk-image-upload" className="cursor-pointer">
                                    <div className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-purple-700 bg-purple-50 border border-purple-200 rounded-xl hover:bg-purple-100 transition-all">
                                        <Upload className="h-4 w-4" />
                                        {t("orders.bulk.addMore")}
                                    </div>
                                </label>

                                <div className="flex items-center gap-3">
                                    <button
                                        onClick={onClose}
                                        className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-800 dark:text-muted-foreground dark:hover:text-foreground transition-colors"
                                        disabled={isProcessing || isCreating}
                                    >
                                        {t("common.cancel")}
                                    </button>
                                    <button
                                        onClick={handleBulkCreate}
                                        disabled={ready.length === 0 || isProcessing || isCreating}
                                        className="flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 rounded-xl shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                        {isCreating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Package className="h-4 w-4" />}
                                        {t("orders.bulk.create", { count: ready.length })}
                                    </button>
                                </div>
                            </div>
                        </>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}
