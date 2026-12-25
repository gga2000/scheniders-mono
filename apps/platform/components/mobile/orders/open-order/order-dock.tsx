"use client";

import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, Loader2, Phone, Trash2, type LucideIcon } from "lucide-react";
import { DEFAULT_TRANSITION } from "@scheniders/ui/motion";
import { WhatsAppGlyph } from "@/components/orders/auto-send/whatsapp-glyph";
import type { OrderDetailsView, OrderSheetRun } from "@/components/orders/order-details/use-order-details-model";
import { PHONE_DISPLAY, PHONE_LOOK } from "@/components/mobile/shell/phone-look";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { validatePhoneDetailed } from "@/lib/order-utils";
import { callOutcomesOf, phoneDockOf } from "@/lib/orders/phone-dock";
import { cn, getBaseOrderId } from "@/lib/utils";
import type { Order } from "@/types/order";

/** The words on the big button, by the status it moves the order to. */
const STEP_KEYS: Partial<Record<Order["status"], string>> = {
    contacted: "phone.orders.step.contacted",
    confirmed: "phone.orders.step.confirmed",
    in_transit: "phone.orders.step.inTransit",
    delivered: "phone.orders.step.delivered",
    completed: "phone.orders.step.completed",
};

const GOLD = "flex min-h-[62px] min-w-0 flex-1 items-center justify-center gap-2.5 rounded-[22px] px-4 text-[19px] font-extrabold active:scale-[0.99] disabled:opacity-60 [&_svg]:h-[22px] [&_svg]:w-[22px]";
const QUIET = "flex min-h-[54px] min-w-0 flex-1 items-center justify-center gap-2 rounded-[18px] bg-white/12 px-3 text-[16px] font-bold text-white active:scale-[0.98] disabled:opacity-50 [&_svg]:h-5 [&_svg]:w-5";
const ROUND = "grid h-[62px] w-[62px] shrink-0 place-items-center rounded-[22px] bg-white/12 text-white active:scale-95 [&_svg]:h-6 [&_svg]:w-6";
const SMALL_ROUND = "grid h-11 w-11 place-items-center rounded-full bg-white/12 text-white active:scale-95 [&_svg]:h-5 [&_svg]:w-5";
const TEXT = "mt-1 flex min-h-[48px] min-w-0 flex-1 items-center justify-center px-2 text-[16px] font-bold text-white/80 active:text-white";
const goldStyle = { background: PHONE_LOOK.gold, color: PHONE_LOOK.ink };

interface OrderDockProps {
    m: OrderDetailsView;
    /** Orders one after another: the way past this one. */
    run?: OrderSheetRun;
    /** The order only just came up: no tap counts yet. */
    arriving?: boolean;
}

/**
 * The bottom of an open order: the one thing it waits for, in gold, where the
 * thumb already is. A new order asks for the call, then for what came of it;
 * a confirmed one for the next step of its road. While the order is edited,
 * or about to be deleted, that decision takes the place instead.
 */
export function OrderDock({ m, run, arriving = false }: OrderDockProps) {
    const { order, t, isEditing, isSaving, handleCancel, primeEdit, onStatusUpdate, isUpdatingStatus, handleStatusChange, handleWhatsApp, orderStatusLabel, showDeleteConfirm, deleteCountdown, isDeleting, handleDeleteConfirm, handleCancelDelete } = m;
    const { language } = useLanguage();
    const dir = useTextDir();
    const [calledId, setCalledId] = useState<string | null>(null);

    const isReturn = Boolean(order.is_return);
    const canCall = validatePhoneDetailed(order.phone).isValid;
    const dock = onStatusUpdate ? phoneDockOf(order) : ({ kind: "rest" } as const);
    const called = calledId === order.id;
    // Without a number to ring there is only the answer left to write down.
    const asksOutcome = dock.kind === "outcome" || (dock.kind === "call" && (called || !canCall));
    const Arrow = language === "ar" ? ArrowLeft : ArrowRight;
    const spinnerOr = (Icon: LucideIcon) => (isUpdatingStatus ? <Loader2 className="animate-spin" /> : <Icon />);

    const callLink = (className: string, children: ReactNode, label?: string) => (
        <a href={`tel:${order.phone}`} onClick={() => setCalledId(order.id)} aria-label={label} className={className} data-testid="phone-order-call">{children}</a>
    );
    const roundCall = canCall && callLink(ROUND, <Phone />, t("phone.orders.call"));
    const roundWhatsApp = (
        <button type="button" onClick={handleWhatsApp} aria-label={t("orderWindow.openWhatsApp")} className={ROUND}><WhatsAppGlyph /></button>
    );
    const title = (text: string, aside?: ReactNode) => (
        <div className="flex min-h-[44px] items-center justify-between gap-3 px-1 pb-2.5">
            <p className={cn(PHONE_DISPLAY, "min-w-0 text-[21px] font-bold leading-tight tracking-normal text-white")}>{text}</p>
            {aside}
        </div>
    );

    const next = run && (
        <button type="button" onClick={run.onNext} className={TEXT} data-testid="phone-run-next">
            {t(run.waiting ? "phone.run.skip" : "phone.run.next")}
        </button>
    );

    let face: string;
    let body: ReactNode;
    if (showDeleteConfirm) {
        face = "delete";
        body = (
            <>
                {title(t("orderDetail.deleteOrderTitle"))}
                <p className="px-1 pb-3 text-[15px] leading-relaxed text-white/75">{t("orderDetail.deleteOrderMsg").replace("{id}", getBaseOrderId(order.order_id))}</p>
                <div className="flex gap-2">
                    <button type="button" onClick={handleCancelDelete} className={QUIET}>{t("orderDetail.cancel")}</button>
                    <button type="button" onClick={() => void handleDeleteConfirm()} disabled={deleteCountdown > 0 || isDeleting} className={cn(QUIET, "bg-red-600 tabular-nums")}>
                        <Trash2 />
                        {deleteCountdown > 0 ? t("orderDetail.waitDelete").replace("{n}", String(deleteCountdown)) : isDeleting ? t("orderDetail.deleting") : t("orderDetail.permanentDelete")}
                    </button>
                </div>
            </>
        );
    } else if (isEditing) {
        face = "edit";
        body = (
            <div className="flex gap-2">
                <button type="button" onClick={handleCancel} disabled={isSaving} className={cn(QUIET, "min-h-[62px] flex-none rounded-[22px] px-6 text-[17px]")}>{t("orderDetail.cancel")}</button>
                <button type="button" onClick={primeEdit.requestSave} disabled={isSaving} className={GOLD} style={goldStyle} data-testid="phone-order-save">
                    {isSaving ? <Loader2 className="animate-spin" /> : <Check />}
                    {isSaving ? t("orderDetail.saving") : t("orderDetail.saveChanges")}
                </button>
            </div>
        );
    } else if (asksOutcome) {
        const { main, others } = callOutcomesOf(order);
        face = "outcome";
        body = (
            <>
                {title(
                    t(dock.kind === "outcome" && !called ? "phone.order.outcome.decided" : "phone.order.outcome.title"),
                    <span className="flex shrink-0 gap-2">
                        {canCall && callLink(SMALL_ROUND, <Phone />, t("phone.order.callAgain"))}
                        <button type="button" onClick={handleWhatsApp} aria-label={t("orderWindow.openWhatsApp")} className={SMALL_ROUND}><WhatsAppGlyph /></button>
                    </span>,
                )}
                <div className="flex">
                    <button type="button" onClick={() => handleStatusChange(main)} disabled={isUpdatingStatus} className={GOLD} style={goldStyle} data-testid="phone-order-step">
                        {spinnerOr(Check)}
                        {t("phone.orders.step.confirmed")}
                    </button>
                </div>
                <div className="mt-2 flex gap-2">
                    {others.map((status) => (
                        <button key={status} type="button" onClick={() => handleStatusChange(status)} disabled={isUpdatingStatus} data-outcome={status} className={QUIET}>
                            {t(`phone.order.outcome.${status}`)}
                        </button>
                    ))}
                </div>
            </>
        );
    } else if (dock.kind === "call") {
        face = "call";
        body = (
            <>
                <div className="flex gap-2">
                    <a href={`tel:${order.phone}`} onClick={() => setCalledId(order.id)} className={GOLD} style={goldStyle} data-testid="phone-order-call">
                        <Phone />
                        {t("phone.orders.call")}
                    </a>
                    {roundWhatsApp}
                </div>
                <div className="flex">
                    <button type="button" onClick={() => setCalledId(order.id)} className={TEXT} data-testid="phone-order-called">
                        {t("phone.order.called")}
                    </button>
                    {next}
                </div>
            </>
        );
    } else if (dock.kind === "step") {
        const { next: status } = dock;
        const key = STEP_KEYS[status];
        face = "step";
        body = (
            <div className="flex gap-2">
                <button type="button" onClick={() => handleStatusChange(status)} disabled={isUpdatingStatus} className={GOLD} style={goldStyle} data-testid="phone-order-step">
                    {isUpdatingStatus && <Loader2 className="animate-spin" />}
                    {key ? t(key) : orderStatusLabel(status, isReturn)}
                    {!isUpdatingStatus && <Arrow />}
                </button>
                {roundCall}
                {roundWhatsApp}
            </div>
        );
    } else if (dock.kind === "refund") {
        face = "refund";
        body = (
            <>
                {title(t("phone.order.refundAsk"))}
                <div className="flex gap-2">
                    <button type="button" onClick={() => handleStatusChange("refund_delivered")} disabled={isUpdatingStatus} className={GOLD} style={goldStyle} data-testid="phone-order-step">
                        {spinnerOr(Check)}
                        {t("orderDetail.refundDelivered")}
                    </button>
                    <button type="button" onClick={() => handleStatusChange("refund_failed")} disabled={isUpdatingStatus} className={cn(QUIET, "min-h-[62px] flex-none rounded-[22px] px-5")}>{t("orderDetail.refundFailed")}</button>
                </div>
            </>
        );
    } else {
        face = "rest";
        body = (
            <div className="flex gap-2">
                {canCall && callLink(cn(QUIET, "min-h-[58px] rounded-[20px]"), <><Phone />{t("phone.orders.call")}</>)}
                <button type="button" onClick={handleWhatsApp} className={cn(QUIET, "min-h-[58px] rounded-[20px]")}><WhatsAppGlyph />{t("orderDetail.whatsApp")}</button>
            </div>
        );
    }

    return (
        <div
            dir={dir}
            data-testid="phone-order-dock"
            data-face={face}
            className="relative z-10 -mt-7 shrink-0 rounded-t-[28px] px-3 pt-3.5"
            style={{ background: PHONE_LOOK.ink, paddingBottom: "max(0.875rem, env(safe-area-inset-bottom))" }}
        >
            {/* The first face comes up with the sheet; only a change of face moves by itself. */}
            <AnimatePresence initial={false}>
                <motion.div key={`${order.id}-${face}`} inert={arriving} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={DEFAULT_TRANSITION}>
                    {body}
                    {/* The call face holds it beside «called»; a decision on screen comes first. */}
                    {face !== "call" && face !== "edit" && face !== "delete" && next && <div className="flex">{next}</div>}
                </motion.div>
            </AnimatePresence>
        </div>
    );
}
