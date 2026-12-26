"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { MoreHorizontal, Pencil, X } from "lucide-react";
import { BottomSheetContent, BottomSheetGrip, DialogDescription, DialogTitle } from "@scheniders/ui/dialog";
import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import { AfterSaleLossChip } from "@/components/orders/after-sale-loss-chip";
import { CancellationReasonDialog } from "@/components/orders/cancellation-reason-dialog";
import { ConfirmHelperBox } from "@/components/orders/confirm-helper-box";
import { OrderAdProfit } from "@/components/orders/order-ad-profit";
import { PrimeEditReview } from "@/components/orders/order-details/prime-edit-review";
import type { OrderDetailsView, OrderSheetRun } from "@/components/orders/order-details/use-order-details-model";
import { OrderGiftBlock } from "@/components/orders/order-gift-block";
import { PhotoZoom, type ZoomedImage } from "@/components/orders/order-window/photo-zoom";
import { RefundBanner } from "@/components/orders/refund-banner";
import { RefundEntry } from "@/components/orders/refund-entry";
import { ReplaceEntry } from "@/components/orders/replace-entry";
import { ReplacementBanner } from "@/components/orders/replacement-banner";
import { OwnTestBand } from "@/components/orders/card/own-test-band";
import { ShopperRequests } from "@/components/orders/shopper-requests";
import { OrderStatusSheet } from "@/components/mobile/orders/order-status-sheet";
import { PHONE_DISPLAY, PHONE_LOOK } from "@/components/mobile/shell/phone-look";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePhoneMarkFacts } from "@/hooks/use-phone-mark-facts";
import { formatOrderNamedDateTime } from "@/lib/order-format-utils";
import { orderListTotal } from "@/lib/order-money";
import { phoneMarks } from "@/lib/orders/phone-marks";
import { cn, formatIQD, getBaseOrderId } from "@/lib/utils";
import { OrderAlerts } from "./order-alerts";
import { OrderCustomer } from "./order-customer";
import { OrderDock } from "./order-dock";
import { OrderEditForm } from "./order-edit-form";
import { OrderFacts } from "./order-facts";
import { OrderHero } from "./order-hero";
import { OrderHistorySheet } from "./order-history-sheet";
import { OrderMoreSheet } from "./order-more-sheet";
import { OrderNotes } from "./order-notes";
import { OrderProducts } from "./order-products";
import { OrderSection } from "./parts";

const HEADER_BUTTON = "grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/12 text-white active:scale-95 [&_svg]:h-5 [&_svg]:w-5";
const AFTER_SALE_BUTTON = "inline-flex min-h-[54px] min-w-0 flex-1 items-center justify-center gap-2 rounded-[18px] bg-foreground/[0.06] px-3 text-[16px] font-bold text-foreground active:scale-[0.98] disabled:opacity-50 [&_svg]:h-5 [&_svg]:w-5";

/** How far the page scrolls before the header takes over the name and the amount. */
const HEADER_TAKES_OVER = 72;

/** How far to the side the next order of a run comes in from. */
const NEXT_ORDER_SHIFT = 40;

/** The next order of a run comes up under the thumb: until this long after, a tap is the tail of the last one. */
const NEXT_ORDER_SETTLES_MS = 450;

interface PhoneOrderSheetProps {
    m: OrderDetailsView;
    /** Orders one after another: this one's place among them, and the way past it. */
    run?: OrderSheetRun;
}

/**
 * An order opened on a phone. Three layers that never move from their place:
 * who and how much on ink at the top, the order on white in the middle, and
 * at the bottom, under the thumb, the one thing it waits for in gold.
 */
export function PhoneOrderSheet({ m, run }: PhoneOrderSheetProps) {
    const { order, setOrder, onClose, closeByButton, t, isEditing, isSaving, handleEdit, primeEdit, formData, handleStatusChange, isUpdatingStatus, closeDialog, setCloseDialog, closeOrder } = m;
    const { language } = useLanguage();
    const dir = useTextDir();
    const [sheet, setSheet] = useState<"status" | "more" | "history" | null>(null);
    const [zoomed, setZoomed] = useState<ZoomedImage | null>(null);
    // A new order, or the edit form, is a new page: it starts at its top.
    const page = `${order.id}:${isEditing}`;
    const [scrolledPage, setScrolledPage] = useState<string | null>(null);
    const scrolled = scrolledPage === page;

    const [settledId, setSettledId] = useState(order.id);
    const arriving = run !== undefined && settledId !== order.id;
    useEffect(() => {
        const timer = setTimeout(() => setSettledId(order.id), NEXT_ORDER_SETTLES_MS);
        return () => clearTimeout(timer);
    }, [order.id]);

    const number = order.order_id?.startsWith("CHK-") ? `CHK ${getBaseOrderId(order.order_id)}` : `#${getBaseOrderId(order.order_id)}`;
    const sold = (order.status === "delivered" || order.status === "completed") && !order.is_return;
    const reviewing = Boolean(primeEdit.review && primeEdit.view);
    const facts = usePhoneMarkFacts()(order);
    const marks = phoneMarks(order, facts, { t, language });

    return (
        <BottomSheetContent
            flush
            onClose={onClose}
            data-testid="phone-order-sheet"
            className={cn(balooArabic.variable, balooDigits.variable, "h-[94dvh] max-h-[94dvh] overflow-hidden border-0")}
            style={{ background: PHONE_LOOK.ink }}
        >
            <BottomSheetGrip className="shrink-0 px-4 pb-2 pt-2.5 text-white">
                <span aria-hidden="true" className="mx-auto block h-1.5 w-10 rounded-full bg-white/25" />
                {run?.progress}
                <div dir={dir} className="mt-2 flex items-center gap-2">
                    <DialogTitle asChild>
                        <div className="min-w-0 flex-1 ps-1 tracking-normal">
                            {isEditing ? (
                                <span className={cn(PHONE_DISPLAY, "block truncate text-[21px] font-bold leading-tight text-white")}>{t("orderWindow.editing")}</span>
                            ) : scrolled ? (
                                <>
                                    <span dir="auto" className={cn(PHONE_DISPLAY, "text-page-side block truncate text-[18px] font-bold leading-tight text-white")}>{order.customer_name}</span>
                                    <bdi className="block text-[15px] font-bold tabular-nums text-white/70">{formatIQD(orderListTotal(order))}</bdi>
                                </>
                            ) : (
                                <>
                                    <span className="block text-[17px] font-bold leading-snug tabular-nums text-white"><bdi dir="ltr">{number}</bdi></span>
                                    <span className="block text-[14px] font-medium leading-snug text-white/65">{formatOrderNamedDateTime(order.created_at, language)}</span>
                                </>
                            )}
                        </div>
                    </DialogTitle>
                    {!isEditing && (
                        <>
                            <button type="button" onClick={handleEdit} aria-label={t("orderDetail.edit")} data-testid="phone-order-edit-open" className={HEADER_BUTTON}><Pencil /></button>
                            <button type="button" onClick={() => setSheet("more")} aria-label={t("phone.order.options")} data-testid="phone-order-more" className={HEADER_BUTTON}><MoreHorizontal /></button>
                        </>
                    )}
                    <button type="button" onClick={closeByButton} aria-label={t("orders.tip.close")} className={HEADER_BUTTON}><X /></button>
                </div>
                <DialogDescription className="sr-only">{t("orders.ui.detailsFor", { id: order.order_id })}</DialogDescription>
            </BottomSheetGrip>

            <motion.div
                key={page}
                dir={dir}
                initial={arriving ? { opacity: 0, x: dir === "rtl" ? -NEXT_ORDER_SHIFT : NEXT_ORDER_SHIFT } : false}
                animate={{ opacity: 1, x: 0 }}
                onScroll={(event) => setScrolledPage(event.currentTarget.scrollTop > HEADER_TAKES_OVER ? page : null)}
                className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain"
            >
                {!isEditing && <OrderHero m={m} marks={marks} onOpenStatus={() => setSheet("status")} />}
                {isEditing ? (
                    <div className="flex-1 rounded-t-[28px] bg-[var(--background)] text-foreground">
                        {primeEdit.review && primeEdit.view ? (
                            // Saving an edit Prime will get: what changes at Prime, before it is sent.
                            <div className="px-4 pb-10 pt-5">
                                <PrimeEditReview review={primeEdit.review} view={primeEdit.view} city={formData.city ?? order.city ?? ""} isSaving={isSaving} onSave={primeEdit.confirm} onBack={primeEdit.back} />
                            </div>
                        ) : (
                            <OrderEditForm m={m} onZoom={setZoomed} />
                        )}
                    </div>
                ) : (
                    <div className="flex-1 rounded-t-[28px] bg-[var(--card-bg)] pb-12 text-foreground">
                        <div className="space-y-2.5 px-4 pt-4 empty:hidden">
                            <OrderAlerts marks={marks} twins={facts.duplicateAlert} />
                            <OwnTestBand order={order} />
                            <ShopperRequests order={order} onCancel={() => setCloseDialog({ status: "cancelled", open: true })} />
                            <RefundBanner order={order} />
                            <ReplacementBanner order={order} />
                            <AfterSaleLossChip phone={order.phone} />
                            <OrderNotes order={order} deliverySaid={marks.some(({ id, detail }) => detail !== undefined && (id === "delivery" || id === "unsent"))} />
                            {/* The confirm helper (a shop switch): the offer to suggest while confirming a new order */}
                            <ConfirmHelperBox order={order} onAdded={(next) => setOrder((current) => (current ? { ...current, ...next } : current))} />
                        </div>
                        <OrderProducts m={m} onZoom={setZoomed} />
                        <OrderCustomer m={m} />
                        <div className="px-4 pb-4 empty:hidden"><OrderGiftBlock order={order} /></div>
                        {sold && (
                            <OrderSection title={t("phone.order.afterSale")}>
                                <div className="flex gap-2">
                                    <RefundEntry order={order} className={AFTER_SALE_BUTTON} />
                                    <ReplaceEntry order={order} className={AFTER_SALE_BUTTON} />
                                </div>
                            </OrderSection>
                        )}
                        <div className="px-4 pb-4 empty:hidden"><OrderAdProfit order={order} /></div>
                        <OrderFacts order={order} />
                    </div>
                )}
            </motion.div>

            {!reviewing && <OrderDock m={m} run={run} arriving={arriving} />}

            <OrderStatusSheet order={order} open={sheet === "status"} onClose={() => setSheet(null)} onPick={handleStatusChange} busy={isUpdatingStatus} />
            <OrderMoreSheet m={m} open={sheet === "more"} onClose={() => setSheet(null)} onOpenHistory={() => setSheet("history")} />
            <OrderHistorySheet order={order} open={sheet === "history"} onClose={() => setSheet(null)} />
            <PhotoZoom image={zoomed} onClose={() => setZoomed(null)} />

            {/* Cancel / reject: the same reasons dialog as the list, with Undo, inside the sheet so it stays clickable. */}
            <div dir={dir} className="contents">
                <CancellationReasonDialog
                    open={closeDialog.open}
                    onClose={() => setCloseDialog((current) => ({ ...current, open: false }))}
                    onConfirm={(reason, reasonId, ourFault) => { void closeOrder(order, closeDialog.status, reason, reasonId, ourFault); }}
                    order={order}
                    customerName={order.customer_name}
                    orderId={order.sequence_number ? String(order.sequence_number) : order.order_id}
                    type={closeDialog.status === "rejected" ? "reject" : "cancel"}
                />
            </div>
        </BottomSheetContent>
    );
}
