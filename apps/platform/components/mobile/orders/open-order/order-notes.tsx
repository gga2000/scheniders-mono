"use client";

import { Lock, StickyNote, Truck } from "lucide-react";
import type { ReactNode } from "react";
import { useLanguage } from "@/hooks/use-language";
import { orderReasonText, showReorderNote } from "@/lib/order-format-utils";
import { cn } from "@/lib/utils";
import type { Order } from "@/types/order";

function NoteCard({ kind, icon, label, tone, children }: { kind: string; icon: ReactNode; label: string; tone: string; children: ReactNode }) {
    return (
        <div data-note={kind} className={cn("rounded-[20px] px-4 py-3.5", tone)}>
            <p className="flex items-center gap-1.5 text-[14px] font-bold opacity-80 [&_svg]:h-4 [&_svg]:w-4">{icon}{label}</p>
            {/* dir="auto": a note reads in the direction of its own first letter. */}
            <p dir="auto" className="mt-1 whitespace-pre-line text-start text-[17px] font-semibold leading-relaxed">{children}</p>
        </div>
    );
}

interface OrderNotesProps {
    order: Order;
    /** What was written about the delivery is said already, in the lines over this. */
    deliverySaid: boolean;
}

/**
 * What was written on the order, read before the call: why it ended, the
 * customer's note, the shop's own, then the delivery's. An order with nothing
 * written shows nothing.
 */
export function OrderNotes({ order, deliverySaid }: OrderNotesProps) {
    const { t } = useLanguage();
    const note = order.notes?.trim();
    const internal = order.internal_notes?.trim();
    const reason = (order.status === "rejected" || order.status === "cancelled") && order.rejection_reason;
    const delivery = !deliverySaid && order.delivery_note?.trim();
    if (!note && !internal && !reason && !delivery) return null;
    return (
        <div className="space-y-2.5">
            {reason && (
                <NoteCard kind="reason" icon={null} label={t("orderDetail.rejectionReason")} tone="bg-red-50 text-red-950 dark:bg-red-500/10 dark:text-red-200">
                    {orderReasonText(reason, t)}
                </NoteCard>
            )}
            {note && (
                <NoteCard kind="invoice" icon={<StickyNote />} label={t("orderDetail.orderNotes")} tone="bg-amber-100 text-amber-950 dark:bg-amber-400/15 dark:text-amber-100">
                    {showReorderNote(note, (orderId) => t("orders.note.reorderFrom", { orderId }))}
                </NoteCard>
            )}
            {internal && (
                <NoteCard kind="internal" icon={<Lock />} label={t("orderDetail.internalNotes")} tone="bg-sky-50 text-sky-950 dark:bg-sky-400/10 dark:text-sky-100">
                    {internal}
                </NoteCard>
            )}
            {delivery && (
                <NoteCard kind="delivery" icon={<Truck />} label={t("phone.order.deliveryNote")} tone="bg-foreground/[0.05] text-foreground">
                    {delivery}
                </NoteCard>
            )}
        </div>
    );
}
