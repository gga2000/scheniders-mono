"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Loader2, Mic, PackageX, Pencil, Square } from "lucide-react";
import { useState, type ReactNode } from "react";
import { DEFAULT_TRANSITION } from "@scheniders/ui/motion";
import { stockKeyOf, type CreateOrderModel } from "@/components/orders/create-order/use-create-order-model";
import type { CreateOrderMoney } from "@/components/orders/create-order/use-create-order-money";
import { DOCK_GOLD, DOCK_QUIET, goldStyle, PhoneDock } from "@/components/mobile/shell/phone-dock";
import { BIG_DIGITS, PHONE_DISPLAY } from "@/components/mobile/shell/phone-look";
import { PhoneNumberSheet } from "@/components/mobile/shell/phone-number-sheet";
import { useTextDir } from "@/hooks/use-language";
import { formatVoiceLength } from "@/lib/support/voice";
import { cn, formatIQD } from "@/lib/utils";
import { VOICE_ORDER_MAX_SECONDS } from "@/lib/voice/voice-order-limits";
import { NewOrderBasketButton } from "./new-order-basket-button";

/**
 * The bottom of the form: what the customer pays beside the one gold button.
 * Whatever needs an answer first takes the place: a recording to stop, stock
 * that does not reach, an order that was saved already.
 */
export function NewOrderDock({ m, money }: { m: CreateOrderModel; money: CreateOrderMoney }) {
    const { t, voiceRecorder: recorder, isAnalyzingVoice, isAnalyzingImage, savedEarlier, openSavedEarlier, saveAsNewOrder, isCreating, handleCreate, stockWarning, formData } = m;
    const dir = useTextDir();
    // The warning is about these lines only: change one and it is out of date.
    const short = stockWarning !== null && stockWarning.items === stockKeyOf(formData.items) ? stockWarning.shortfalls : null;

    const title = (text: string) => <p className={cn(PHONE_DISPLAY, "px-1 pb-2.5 text-[21px] font-bold leading-tight tracking-normal")}>{text}</p>;
    const waiting = (text: string) => <p role="status" className="flex min-h-[62px] items-center justify-center gap-3 text-[18px] font-bold"><Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />{text}</p>;

    let face = "create";
    let body: ReactNode = <CreateFace m={m} money={money} />;
    if (recorder.recording) {
        face = "recording";
        body = (
            <>
                <div className="flex items-center justify-between gap-3 px-1 pb-3">
                    <span className="flex min-w-0 items-center gap-3">
                        <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-red-600 motion-safe:animate-pulse"><Mic className="h-5 w-5" /></span>
                        <span className="min-w-0">
                            <span className="block text-[17px] font-bold leading-snug">{t("orders.create.win.listening")}</span>
                            <span className="block text-[14px] leading-snug text-white/70">{t("voice.order.hint")}</span>
                        </span>
                    </span>
                    <span dir="ltr" className={cn(BIG_DIGITS, "shrink-0 text-[26px] font-bold")}>{formatVoiceLength(recorder.seconds)}<span className="text-[16px] text-white/60"> / {formatVoiceLength(VOICE_ORDER_MAX_SECONDS)}</span></span>
                </div>
                <div className="flex gap-2">
                    <button type="button" onClick={recorder.cancel} className={cn(DOCK_QUIET, "min-h-[62px] flex-none rounded-[22px] px-5")}>{t("common.cancel")}</button>
                    <button type="button" onClick={recorder.stop} className={DOCK_GOLD} style={goldStyle} data-testid="phone-voice-stop"><Square className="fill-current" aria-hidden="true" />{t("voice.stop")}</button>
                </div>
            </>
        );
    } else if (isAnalyzingVoice || isAnalyzingImage) {
        face = "reading";
        body = waiting(t(isAnalyzingVoice ? "voice.order.reading" : "orders.create.analyzing"));
    } else if (savedEarlier) {
        face = "saved";
        body = (
            <>
                <p role="alert" className="px-1 pb-3 text-[16px] font-bold leading-snug">{t("orders.create.savedEarlier", { id: savedEarlier.number })}</p>
                <div className="flex gap-2">
                    <button type="button" onClick={() => void saveAsNewOrder()} disabled={isCreating} className={cn(DOCK_QUIET, "min-h-[62px] rounded-[22px]")}>{t("orders.create.savedEarlierNew")}</button>
                    <button type="button" onClick={openSavedEarlier} disabled={isCreating} className={DOCK_GOLD} style={goldStyle}>{t("orders.create.savedEarlierOpen", { id: savedEarlier.number })}</button>
                </div>
            </>
        );
    } else if (short) {
        face = "short";
        body = (
            <div role="alert">
                {title(t("phone.newOrder.short"))}
                <ul className="max-h-[30dvh] space-y-1.5 overflow-y-auto px-1 pb-3">
                    {short.map((line) => (
                        <li key={line.key} className="flex items-start gap-2.5 text-[15px] leading-snug">
                            <PackageX className="mt-0.5 h-[18px] w-[18px] shrink-0 text-red-300" aria-hidden="true" />
                            <span className="min-w-0"><bdi className="font-bold">{line.name}{line.isOpenBox ? ` (${t("orders.create.openBox")})` : ""}</bdi> <span className="text-white/75">{t("orders.create.needs", { count: line.need })} {line.left < 0 ? t("orders.create.oversold", { count: Math.abs(line.left) }) : t("orders.create.onlyLeft", { count: line.left })}</span></span>
                        </li>
                    ))}
                </ul>
                {stockWarning?.asked === "basket"
                    ? <NewOrderBasketButton m={m} anyway />
                    : <CreateButton m={m} label={t("phone.newOrder.anyway")} onCreate={() => void handleCreate()} />}
            </div>
        );
    }

    return (
        <PhoneDock dir={dir} data-testid="phone-new-order-dock" data-face={face} className="-mt-7">
            {/* The first face comes up with the sheet; only a change of face moves by itself. */}
            <AnimatePresence initial={false}>
                <motion.div key={face} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={DEFAULT_TRANSITION}>{body}</motion.div>
            </AnimatePresence>
        </PhoneDock>
    );
}

function CreateButton({ m: { isCreating, busy, limitBlocked }, label, onCreate }: { m: CreateOrderModel; label: string; onCreate: () => void }) {
    return (
        <button type="button" onClick={onCreate} disabled={busy || Boolean(limitBlocked)} aria-busy={isCreating} className={cn(DOCK_GOLD, "w-full")} style={goldStyle} data-testid="phone-order-create">
            {isCreating && <Loader2 className="animate-spin" aria-hidden="true" />}
            {label}
        </button>
    );
}

function CreateFace({ m, money }: { m: CreateOrderModel; money: CreateOrderMoney }) {
    const { t, orderType, takePricing, formData, total, handleCreate } = m;
    const [typing, setTyping] = useState(false);
    const isTake = orderType === "take";
    // Stock handed out for free comes to nothing, and an empty order has no total yet.
    const hasTotal = formData.items.length > 0 && !(isTake && takePricing === "free");
    const amount = (
        <>
            <span className="flex items-center gap-1.5 text-[14px] font-bold text-white/70">{t("orders.create.total")}{!isTake && <Pencil className="h-3.5 w-3.5" aria-hidden="true" />}</span>
            <bdi className={cn(BIG_DIGITS, "block whitespace-nowrap text-[24px] font-bold leading-tight")} data-testid="phone-order-total">{formatIQD(total)}</bdi>
        </>
    );
    return (
        <>
            {orderType === "delivery" && formData.items.length > 0 && <NewOrderBasketButton m={m} />}
            <div className="flex items-center gap-3">
                {hasTotal && (isTake ? <div className="shrink-0 ps-2">{amount}</div> : (
                    <button type="button" onClick={() => setTyping(true)} aria-label={`${t("orderWindow.total.edit")}: ${formatIQD(total)}`} className="min-h-[62px] shrink-0 rounded-[22px] pe-1 ps-2 text-start active:opacity-75">{amount}</button>
                ))}
                <CreateButton m={m} label={t(isTake ? "orders.create.takeCreate" : "orders.create.create")} onCreate={() => void handleCreate()} />
                <PhoneNumberSheet
                    open={typing}
                    onClose={() => setTyping(false)}
                    title={t("orderWindow.total.edit")}
                    value={total}
                    thousands
                    hint={(typed) => (typed === total ? t("phone.newOrder.totalHint")
                        : typed < total ? t("phone.newOrder.totalLess", { amount: formatIQD(total - typed) })
                        : t("phone.newOrder.totalMore", { amount: formatIQD(typed - total) }))}
                    onDone={(typed) => { if (typed !== total) money.setOrderTotal(typed); }}
                />
            </div>
        </>
    );
}
