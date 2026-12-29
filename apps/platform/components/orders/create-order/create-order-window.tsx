"use client";

import { AlertTriangle, Ban, CalendarClock, FilePen, FileText, RefreshCw, Save, X } from "lucide-react";
import { DialogDescription, DialogWindowContent } from "@scheniders/ui/dialog";
import { useTextDir } from "@/hooks/use-language";
import { formatScheduledDate } from "@/lib/order-format-utils";
import { cn, formatIQD } from "@/lib/utils";
import { VoiceMicButton } from "@/components/voice/voice-mic-button";
import { FIELD_TONE, SectionTitle } from "../order-window/order-window-section";
import { OW_BTN, OW_CARD, OW_FIELD, OW_OVERLAY, OW_WINDOW_FRAME, OW_WINDOW_VARS } from "../order-window/ui";
import type { CreateOrderModel } from "./use-create-order-model";
import type { CreateOrderMoney } from "./use-create-order-money";
import { CreateOrderWindowHeader } from "./create-order-window-header";
import { CreateOrderWindowProducts } from "./create-order-window-products";
import { CreateOrderWindowCustomer } from "./create-order-window-customer";
import { CreateOrderWindowSource } from "./create-order-window-source";
import { CreateOrderTakeSection } from "./create-order-take-section";
import { CreateOrderDraftNotes } from "./create-order-draft-notes";
import { CreateOrderBasketButton } from "./create-order-basket-button";
import { CreateOrderSentBasket } from "./create-order-sent-basket";
import { FillMark } from "./fill-effect";
import { CreateOrderSavedEarlier } from "./create-order-saved-earlier";

/** From 1140px wide the two columns scroll on their own; below it, the body scrolls as one column. */
const COLUMN = "flex min-w-0 flex-col gap-3 min-[1140px]:min-h-0 min-[1140px]:overflow-y-auto";
const NOTE = "flex items-center gap-2 rounded-xl px-3 py-2 text-xs";

/**
 * The New order window on wide screens, built like the order window: a fixed
 * header, two columns (what is ordered on the left, who it goes to on the
 * right) and a fixed footer with the total and the create buttons. Most
 * orders fit with no scrolling at 1512x833. Phones keep the sheet in
 * CreateOrderModal.
 */
export function CreateOrderWindow({ m, money }: { m: CreateOrderModel; money: CreateOrderMoney }) {
    const dir = useTextDir();
    const {
        t, language, orderType, formData, updateField, limitBlocked, limitWarning, postponeTo, stockWarning,
        isCreating, busy, sentBasket, createAndNew, handleCreate, handleCancel, handleClose, handleSaveDraft, canSaveDraft, hasTyped, total,
    } = m;
    const isTake = orderType === "take";

    return (
        <DialogWindowContent data-create-order-window="" overlayClassName={OW_OVERLAY} className={cn(OW_WINDOW_VARS, OW_WINDOW_FRAME)}>
            <CreateOrderWindowHeader m={m} onClose={handleClose} />
            <DialogDescription className="sr-only">{t("orders.create.subtitle")}</DialogDescription>

            <div className="grid min-h-0 flex-1 grid-cols-1 gap-[18px] overflow-y-auto bg-[var(--ow-body)] px-6 py-3.5 min-[1140px]:grid-cols-[minmax(0,1fr)_420px] min-[1140px]:overflow-hidden">
                <div className={COLUMN}>
                    {/* Where the form came from: put back from this device, a saved draft, or the way back to the last one. */}
                    <CreateOrderDraftNotes m={m} />
                    {limitBlocked && (
                        <div className={cn(NOTE, "border border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/40")}>
                            <Ban className="h-4 w-4 shrink-0 text-red-500" />
                            <div>
                                <p className="text-sm font-medium text-red-800 dark:text-red-300">{t("orders.create.blocked")}</p>
                                <p className="text-red-600 dark:text-red-400">{limitBlocked}</p>
                            </div>
                        </div>
                    )}
                    {limitWarning && !limitBlocked && (
                        <div className={cn(NOTE, "border border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200")}>
                            <AlertTriangle className="h-4 w-4 shrink-0" />
                            <bdi dir={dir}>{limitWarning}</bdi>
                        </div>
                    )}
                    {/* A future date postpones the order (scheduled_date); the placement date stays today. */}
                    {postponeTo && (
                        <p className={cn(NOTE, "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300")}>
                            <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                            <bdi dir={dir}>{t("orders.create.scheduledNote", { date: formatScheduledDate(postponeTo, language) })}</bdi>
                        </p>
                    )}
                    {orderType === "shop" && <p className={cn(NOTE, "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-200")}><bdi dir={dir}>{t("orders.create.shopNote")}</bdi></p>}

                    <CreateOrderWindowProducts m={m} money={money} />

                    {/* What the courier and the customer read on the invoice. */}
                    <section className={cn(OW_CARD, "shrink-0 px-[18px] py-3", FIELD_TONE.address)}>
                        <label htmlFor="create-order-notes" className="mb-1.5 flex items-center gap-2">
                            <SectionTitle tone="address" icon={<FileText />}>{t("orders.create.orderNotes")}</SectionTitle>
                            <span className="text-xs text-muted">{t("orders.create.onInvoice")}</span>
                        </label>
                        <div className="relative isolate">
                            <textarea
                                id="create-order-notes"
                                value={formData.notes}
                                onChange={(e) => updateField("notes", e.target.value)}
                                placeholder={t("orders.create.orderNotesPlaceholder")}
                                rows={2}
                                className={cn(OW_FIELD, "h-auto resize-none py-2 pr-10 leading-snug")}
                            />
                            <FillMark field="notes" />
                            <VoiceMicButton value={formData.notes ?? ""} onValueChange={(next) => updateField("notes", next)} className="right-1.5 top-1.5" />
                        </div>
                    </section>
                </div>

                <div className={COLUMN}>
                    {isTake ? (
                        <section className={cn(OW_CARD, "p-[18px]")}>
                            <CreateOrderTakeSection m={m} />
                        </section>
                    ) : (
                        <>
                            <CreateOrderWindowCustomer m={m} />
                            <CreateOrderWindowSource m={m} />
                        </>
                    )}
                </div>
            </div>

            <CreateOrderSavedEarlier m={m} />
            {stockWarning && (
                <div role="alert" className="mx-6 mb-2 mt-1 shrink-0 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                    <p className="font-bold">{t(stockWarning.asked === "basket" ? "orders.baskets.lowStock" : "orders.create.lowStock")}</p>
                    <ul className="mt-1 space-y-0.5">
                        {stockWarning.shortfalls.map(s => (
                            <li key={s.key}>
                                {s.name}{s.isOpenBox ? ` (${t("orders.create.openBox")})` : ""}: {t("orders.create.needs", { count: s.need })}{" "}
                                {s.left < 0 ? t("orders.create.oversold", { count: Math.abs(s.left) }) : t("orders.create.onlyLeft", { count: s.left })}
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {/* On an iPad held upright the two halves do not fit side by side: the create buttons get the lower row. */}
            <footer className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2.5 border-t border-[var(--card-border)] bg-[var(--ow-tint)] px-6 py-3">
                <div className="flex items-center gap-2">
                    <button type="button" onClick={handleCancel} disabled={busy} className={cn(OW_BTN, "h-11 rounded-[13px] px-4 text-sm")}>
                        <X className="h-4 w-4" />
                        {t("common.cancel")}
                    </button>
                    {/* Only a blank New order is kept as a draft (use-create-order-model). */}
                    {canSaveDraft && (
                        <button
                            type="button"
                            onClick={handleSaveDraft}
                            disabled={busy || !hasTyped}
                            title={t("orders.drafts.saveTip")}
                            className={cn(OW_BTN, "h-11 rounded-[13px] border-blue-200 bg-blue-50 px-4 text-sm text-blue-700 hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300")}
                        >
                            <FilePen className="h-4 w-4" />
                            {t("orders.drafts.saveButton")}
                        </button>
                    )}
                    {orderType === "delivery" && <CreateOrderBasketButton m={m} />}
                </div>

                <div className="ml-auto flex items-center gap-3">
                    <div className="mr-1 flex flex-col items-end whitespace-nowrap">
                        <span className="text-[11.5px] text-muted">{t("orders.create.total")}</span>
                        <span className="text-[22px] font-extrabold leading-tight tabular-nums text-foreground" data-create-order-footer-total="">{formatIQD(total)}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => handleCreate(true)}
                        disabled={busy || !!limitBlocked}
                        className={cn(OW_BTN, "h-11 rounded-[13px] px-4 text-sm")}
                    >
                        {isCreating && createAndNew ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-gray-400/30 border-t-gray-500" /> : <RefreshCw className="h-4 w-4" />}
                        {t("orders.create.createAndNew")}
                    </button>
                    <button
                        type="button"
                        onClick={() => handleCreate()}
                        disabled={busy || !!limitBlocked}
                        className="inline-flex h-11 items-center gap-2 rounded-[13px] bg-[var(--button-success)] px-6 text-[15px] font-bold text-white shadow-md transition-colors hover:bg-[var(--button-success-hover)] disabled:opacity-50"
                    >
                        {isCreating && !createAndNew ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : <Save className="h-4 w-4" />}
                        {isTake ? t("orders.create.takeCreate") : t("orders.create.create")}
                    </button>
                </div>
            </footer>
            {sentBasket && <CreateOrderSentBasket m={m} card={sentBasket} />}
        </DialogWindowContent>
    );
}
