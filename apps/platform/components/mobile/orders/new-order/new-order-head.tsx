"use client";

import { ChevronDown, FilePen, Mic, MoreHorizontal, X } from "lucide-react";
import { useState } from "react";
import { BottomSheetGrip, DialogTitle } from "@scheniders/ui/dialog";
import type { CreateOrderModel } from "@/components/orders/create-order/use-create-order-model";
import { PHONE_DISPLAY } from "@/components/mobile/shell/phone-look";
import { useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { NewOrderDraftsSheet } from "./new-order-drafts-sheet";
import { NewOrderMoreSheet } from "./new-order-more-sheet";
import { NewOrderTypeSheet } from "./new-order-type-sheet";
import { ORDER_TYPES } from "./order-types";

const BUTTON = "relative grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/12 text-white active:scale-95 disabled:opacity-50 [&_svg]:h-5 [&_svg]:w-5";

/** The head of a new order: its name over what kind of order it is (a tap changes it), then the drafts, everything else, and the way out, which keeps what was typed. */
export function NewOrderHead({ m, scrolled }: { m: CreateOrderModel; scrolled: boolean }) {
    const { t, orderType, handleClose, canSaveDraft, otherSavedDrafts, voiceRecorder: recorder, isAnalyzingVoice } = m;
    const dir = useTextDir();
    const [sheet, setSheet] = useState<"type" | "more" | "drafts" | null>(null);
    const close = () => setSheet(null);
    const type = ORDER_TYPES[orderType];
    const drafts = canSaveDraft ? otherSavedDrafts.length : 0;

    return (
        <>
            <BottomSheetGrip className="shrink-0 px-4 pb-2.5 pt-2.5 text-white">
                <span aria-hidden="true" className="mx-auto block h-1.5 w-10 rounded-full bg-white/25" />
                <div dir={dir} className="mt-2 flex items-center gap-2">
                    <div className="relative min-w-0 flex-1 ps-1">
                        <DialogTitle className={cn(PHONE_DISPLAY, "truncate text-[21px] font-bold leading-tight tracking-normal text-white")}>{t("orders.create.title")}</DialogTitle>
                        {/* The button reaches over the title too. */}
                        <button type="button" onClick={() => setSheet("type")} aria-haspopup="dialog" data-testid="phone-order-type" className="mt-1 inline-flex h-7 max-w-full items-center gap-1.5 rounded-full bg-white/12 px-2.5 text-[14px] font-bold text-white after:absolute after:-inset-y-1.5 after:inset-x-0 [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0">
                            <type.icon aria-hidden="true" />
                            <span className="truncate">{t(type.labelKey)}</span>
                            <ChevronDown aria-hidden="true" className="text-white/70" />
                        </button>
                    </div>
                    {scrolled && orderType !== "take" && recorder.supported && !recorder.recording && !isAnalyzingVoice && (
                        <button type="button" onClick={() => void recorder.start()} aria-label={t("orders.create.win.voice")} className={BUTTON}><Mic aria-hidden="true" /></button>
                    )}
                    {drafts > 0 && !scrolled && (
                        <button type="button" onClick={() => setSheet("drafts")} aria-label={`${t("orders.drafts.button")} ${drafts}`} data-testid="phone-order-drafts" className={BUTTON}>
                            <FilePen aria-hidden="true" />
                            <span aria-hidden="true" className="absolute -end-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-white px-1 text-[12px] font-extrabold leading-none tabular-nums text-[#1d1715]">{drafts}</span>
                        </button>
                    )}
                    <button type="button" onClick={() => setSheet("more")} aria-label={t("phone.newOrder.options")} data-testid="phone-order-options" className={BUTTON}><MoreHorizontal aria-hidden="true" /></button>
                    <button type="button" onClick={handleClose} aria-label={t("common.close")} className={BUTTON}><X aria-hidden="true" /></button>
                </div>
            </BottomSheetGrip>
            <NewOrderTypeSheet m={m} open={sheet === "type"} onClose={close} />
            <NewOrderMoreSheet m={m} open={sheet === "more"} onClose={close} />
            <NewOrderDraftsSheet m={m} open={sheet === "drafts"} onClose={close} />
        </>
    );
}
