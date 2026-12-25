import type { CSSProperties, Ref } from "react";
import { deliveryContact } from "@scheniders/shared";
import { FERMI_DISPLAY } from "@/app/fonts/baloo";
import { FERMI_MARK_PATH } from "@/components/layout/fermi-logo";
import { labelReceiptNumber } from "@/lib/dispatch-label";
import type { Order } from "@/lib/supabase";
import { cn } from "@/lib/utils";

/** The label of one box of an order. */
export interface BoxLabel {
    order: Order;
    box: number;
    of: number;
}

/** What the courier reads first on a label, large enough to be read while it falls. */
export function PaperLabel({ label: { order, box, of }, style, ref }: { label: BoxLabel; style: CSSProperties; ref: Ref<HTMLDivElement> }) {
    return (
        <div ref={ref} dir="rtl" style={style} className="relative h-full w-full origin-[90%_0] rounded-[0.7em] text-start text-[#1d1715] shadow-[0_0_0_1px_rgb(29_23_21/0.12)]">
            <div className="absolute inset-x-[2em] top-[0.4em]">
                <p className={cn(FERMI_DISPLAY, "truncate leading-none")}><b className="text-[3.9em] font-extrabold leading-[1.5]">{order.city || "—"}</b></p>
                <p className="mt-[-0.3em] truncate"><b className="text-[1.9em]">{deliveryContact(order).name}</b></p>
                <p className="truncate"><span className="text-[1.5em] text-[#7a7168]">{order.address_details || "—"}</span></p>
            </div>
            <div className="absolute inset-x-[2em] bottom-[1.8em] flex items-center justify-between border-t-2 border-[#1d1715]/15 pt-[1.4em]">
                <bdi className="tabular-nums"><b className="text-[1.8em]">#{labelReceiptNumber(order.order_id)}</b></bdi>
                {of > 1 && <span className="tabular-nums"><b className="text-[1.8em]">{box} من {of}</b></span>}
                <svg viewBox="0 0 114.02 100" className="h-[2.7em]" fill="#d91f36"><path d={FERMI_MARK_PATH} /></svg>
            </div>
        </div>
    );
}
