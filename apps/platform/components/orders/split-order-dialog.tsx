"use client";

import { useState, useEffect } from "react";
import { calculateTotal } from "@/lib/order-utils";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@scheniders/ui/dialog";
import { Button } from "@scheniders/ui/button";
import { Order, OrderItem } from "@/lib/supabase";
import { formatIQD } from "@/lib/utils";
import { ArrowRightLeft, AlertTriangle, Package, RotateCcw } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { orderItemLabel } from "@/lib/orders/item-label";
import { moveOnePiece } from "@/lib/orders/split-lines";
import { keptDiscount } from "@/lib/orders/line-shares";
import { orderDiscount } from "@/lib/orders/order-total";
import { computeCodAmount } from "@/lib/order-money";
import { useTextDir } from "@/hooks/use-language";

interface SplitOrderDialogProps {
    order: Order;
    open: boolean;
    onClose: () => void;
    /** Resolves true when the split went through; false keeps the dialog open with the items as arranged. */
    onConfirm: (keptItems: OrderItem[], returnedItems: OrderItem[]) => Promise<boolean>;
}

export function SplitOrderDialog({ order, open, onClose, onConfirm }: SplitOrderDialogProps) {
    const { t } = useLanguage();
    const [keptItems, setKeptItems] = useState<OrderItem[]>([]);
    const [returnedItems, setReturnedItems] = useState<OrderItem[]>([]);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const dir = useTextDir();
    // Opened from a courier's partial delivery (many-item board, idea 14): the
    // same split, asked the way it happened at the door.
    const door = Boolean(order.attention_reasons?.includes("delivery_partial_delivery"));

    // Initialize items on open
    useEffect(() => {
        if (open && order.items) {
            // Deep copy items to avoid reference issues
            setKeptItems(JSON.parse(JSON.stringify(order.items)));
            setReturnedItems([]);
        }
    }, [open, order.items]);

    // What is off the lines is read from the order's price, as split_order_atomic
    // does, so a price the courier changed is shared too (audit OR-8).
    const initialTotal = calculateTotal(order.items || []);
    const globalDiscount = orderDiscount(order);
    const deliveryFee = order.delivery_fee || 0;

    // One click moves one piece. Lines match on product, size and price, so
    // two sizes of one shirt never trade places (lib/orders/split-lines).
    const moveItem = (item: OrderItem, from: "kept" | "returned") => {
        const source = from === "kept" ? keptItems : returnedItems;
        const target = from === "kept" ? returnedItems : keptItems;
        const moved = moveOnePiece(source, target, item);
        setKeptItems(from === "kept" ? moved.from : moved.to);
        setReturnedItems(from === "kept" ? moved.to : moved.from);
    };

    // Calculations use the shared item-total helper.

    const keptTotal = calculateTotal(keptItems);
    const returnedTotal = calculateTotal(returnedItems);

    // The order discount spreads over the lines by price, rounded the way
    // split_order_atomic rounds it, so these are the amounts the split saves
    // (many-item board, idea 16).
    const keptOff = keptDiscount(globalDiscount, keptTotal, initialTotal);
    const newPrice = keptTotal - keptOff;
    const returnPrice = returnedTotal - (globalDiscount - keptOff);
    /** What a line is really worth after the order discount; null with no discount. */
    const paidFor = (item: OrderItem) => globalDiscount > 0 && initialTotal > 0
        ? Math.round((item.price * item.quantity * (initialTotal - globalDiscount)) / initialTotal)
        : null;

    const handleConfirm = async () => {
        if (returnedItems.length === 0) return;
        setIsSubmitting(true);
        try {
            if (await onConfirm(keptItems, returnedItems)) onClose();
        } catch (error) {
            console.error("Split failed", error);
            toast.error(t("orders.toast.splitFailed"), error instanceof Error ? error.message : t("orderDetail.splitError"));
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={(val) => !isSubmitting && !val && onClose()}>
            <DialogContent className="max-w-3xl bg-[var(--card-bg)] border-[var(--card-border)] p-0 gap-0 overflow-hidden">
                <DialogHeader className="p-6 pb-2">
                    <DialogTitle className="text-xl font-bold flex items-center gap-2">
                        <ArrowRightLeft className="w-5 h-5 text-blue-500" />
                        {door ? t("manyItems.door.title") : t("orders.split.title")}
                    </DialogTitle>
                    <DialogDescription>
                        {door ? t("manyItems.door.desc") : t("orders.split.desc")}
                    </DialogDescription>
                    {door && (
                        // What the courier should hand over now, against what the label said.
                        <p className="mt-2 inline-flex w-fit items-center gap-2 rounded-lg bg-amber-50 px-3 py-1.5 text-sm font-bold text-amber-900 dark:bg-amber-500/10 dark:text-amber-200" data-testid="split-door-cash">
                            <bdi dir={dir}>{t("manyItems.door.cash", { now: formatIQD(computeCodAmount({ ...order, price: Math.round(newPrice) })), before: formatIQD(computeCodAmount(order)) })}</bdi>
                        </p>
                    )}
                </DialogHeader>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-0 min-h-[400px]">
                    {/* LEFT: KEPT ITEMS */}
                    <div className="p-4 border-l border-[var(--card-border)] bg-emerald-50/30 flex flex-col">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="font-bold text-emerald-800 flex items-center gap-2">
                                <Package className="w-4 h-4" />
                                {t("orders.split.received")}
                            </h3>
                            <span className="text-xs bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full">
                                {t("orders.split.currentOrder")}
                            </span>
                        </div>

                        <div className="flex-1 space-y-2 overflow-y-auto max-h-[300px] mb-4">
                            {keptItems.length === 0 && (
                                <div className="text-center py-10 text-muted opacity-50 border-2 border-dashed border-emerald-200 rounded-lg">
                                    {t("orders.split.noItems")}
                                </div>
                            )}
                            <AnimatePresence>
                                {keptItems.map((item, idx) => (
                                    <motion.div
                                        key={`${item.sku}-${idx}`}
                                        initial={{ opacity: 0, x: -20 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        exit={{ opacity: 0, scale: 0.9 }}
                                        className="bg-white p-3 rounded-xl border border-emerald-100 shadow-sm flex items-center justify-between group cursor-pointer hover:border-emerald-300 transition-all"
                                        onClick={() => moveItem(item, "kept")}
                                        title={t("orders.split.moveToReturn")}
                                    >
                                        <div className="flex items-center gap-3">
                                            {item.image_url && (
                                                <picture>
                                                    <source srcSet={`${item.image_url}?format=avif&width=40`} type="image/avif" />
                                                    <source srcSet={`${item.image_url}?format=webp&width=40`} type="image/webp" />
                                                    <img loading="lazy" decoding="async" fetchPriority="low" src={item.image_url} alt="" className="w-10 h-10 rounded-lg object-cover bg-gray-100" />
                                                </picture>
                                            )}
                                            <div>
                                                <p className="font-medium text-sm text-gray-900">{orderItemLabel(item)}</p>
                                                <p className="text-xs text-muted font-mono">
                                                    {formatIQD(item.price)} x {item.quantity}
                                                    {paidFor(item) !== null && (
                                                        <span className="ms-1.5 font-sans font-semibold text-foreground/70" data-testid="split-line-paid">
                                                            <bdi dir={dir}>· {t("manyItems.split.paid", { amount: formatIQD(paidFor(item) ?? 0) })}</bdi>
                                                        </span>
                                                    )}
                                                </p>
                                            </div>
                                        </div>
                                        <ArrowRightLeft className="w-4 h-4 text-gray-300 opacity-0 group-hover:opacity-100 transition-opacity" />
                                    </motion.div>
                                ))}
                            </AnimatePresence>
                        </div>

                        <div className="mt-auto border-t border-emerald-200 pt-4 space-y-1">
                            <div className="flex justify-between text-sm">
                                <span className="text-muted">{t("orders.split.subtotal")}</span>
                                <span className="font-mono">{formatIQD(keptTotal)}</span>
                            </div>
                            <div className="flex justify-between text-sm font-bold text-emerald-700">
                                <span>{t("orders.split.newNet")}</span>
                                <span className="font-mono">{formatIQD(newPrice + deliveryFee)}</span>
                            </div>
                        </div>
                    </div>

                    {/* RIGHT: RETURNED ITEMS */}
                    <div className="p-4 bg-rose-50/30 flex flex-col">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="font-bold text-rose-800 flex items-center gap-2">
                                <RotateCcw className="w-4 h-4" />
                                {t("orders.split.returned")}
                            </h3>
                            <span className="text-xs bg-rose-100 text-rose-700 px-2 py-0.5 rounded-full">
                                {t("orders.split.newOrder")}
                            </span>
                        </div>

                        <div className="flex-1 space-y-2 overflow-y-auto max-h-[300px] mb-4">
                            {returnedItems.length === 0 && (
                                <div className="text-center py-10 text-muted opacity-50 border-2 border-dashed border-rose-200 rounded-lg">
                                    {t("orders.split.clickToMove")}
                                </div>
                            )}
                            <AnimatePresence>
                                {returnedItems.map((item, idx) => (
                                    <motion.div
                                        key={`${item.sku}-${idx}`}
                                        initial={{ opacity: 0, x: 20 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        exit={{ opacity: 0, scale: 0.9 }}
                                        className="bg-white p-3 rounded-xl border border-rose-100 shadow-sm flex items-center justify-between group cursor-pointer hover:border-rose-300 transition-all"
                                        onClick={() => moveItem(item, "returned")}
                                        title={t("orders.split.backToReceived")}
                                    >
                                        <ArrowRightLeft className="w-4 h-4 text-gray-300 opacity-0 group-hover:opacity-100 transition-opacity" />
                                        <div className="flex items-center gap-3 text-right">
                                            <div>
                                                <p className="font-medium text-sm text-gray-900">{orderItemLabel(item)}</p>
                                                <p className="text-xs text-muted font-mono">
                                                    {formatIQD(item.price)} x {item.quantity}
                                                    {paidFor(item) !== null && (
                                                        <span className="ms-1.5 font-sans font-semibold text-foreground/70" data-testid="split-line-paid">
                                                            <bdi dir={dir}>· {t("manyItems.split.paid", { amount: formatIQD(paidFor(item) ?? 0) })}</bdi>
                                                        </span>
                                                    )}
                                                </p>
                                            </div>
                                            {item.image_url && (
                                                <picture>
                                                    <source srcSet={`${item.image_url}?format=avif&width=40`} type="image/avif" />
                                                    <source srcSet={`${item.image_url}?format=webp&width=40`} type="image/webp" />
                                                    <img loading="lazy" decoding="async" fetchPriority="low" src={item.image_url} alt="" className="w-10 h-10 rounded-lg object-cover bg-gray-100" />
                                                </picture>
                                            )}
                                        </div>
                                    </motion.div>
                                ))}
                            </AnimatePresence>
                        </div>

                        <div className="mt-auto border-t border-rose-200 pt-4 space-y-1">
                            <div className="flex justify-between text-sm">
                                <span className="text-muted">{t("orders.split.returnedTotal")}</span>
                                <span className="font-mono">{formatIQD(returnedTotal)}</span>
                            </div>
                            <div className="flex justify-between text-sm font-bold text-rose-700">
                                <span>{t("orders.split.returnedValue")}</span>
                                <span className="font-mono">{formatIQD(returnPrice)}</span>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="p-4 bg-yellow-50 border-t border-yellow-100 flex gap-3 text-sm text-yellow-800">
                    <AlertTriangle className="w-5 h-5 flex-shrink-0 text-yellow-600" />
                    <p>
                        {t("orders.split.noteKept")}{" "}
                        {t("orders.split.noteReturned")}
                    </p>
                </div>

                <DialogFooter className="p-4 bg-[var(--card-bg)] border-t border-[var(--card-border)]">
                    <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
                        {t("common.cancel")}
                    </Button>
                    <Button
                        onClick={handleConfirm}
                        disabled={isSubmitting || returnedItems.length === 0 || keptItems.length === 0}
                        className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-md shadow-blue-500/20"
                    >
                        {isSubmitting ? t("orders.split.splitting") : t("orders.split.confirm")}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
