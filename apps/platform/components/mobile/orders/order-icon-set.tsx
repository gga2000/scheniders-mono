import type { ReactNode } from "react";
import { ChannelGlyph } from "@/components/orders/ad-channel-badge";
import { OrderStatusIcon } from "@/components/orders/order-status-icon";
import { ORDER_STATUS_ICONS } from "@/lib/order-status-icons";
import { AD_GLYPHS, adIconId, markIconId, statusIconId } from "@/lib/orders/order-icon-ids";
import type { PhoneMarkId } from "@/lib/orders/phone-marks";
import { cn } from "@/lib/utils";
import { MARK_ICONS } from "./order-marks";

/** Lucide's own drawing board: a picture fills it, and the <use> that shows it sets the size. */
const BOARD = "h-6 w-6";

function Picture({ id, children }: { id: string; children: ReactNode }) {
    return <symbol id={id} viewBox="0 0 24 24">{children}</symbol>;
}

/** Every picture an order card may need, drawn once and out of sight, so the first text can show one by its name. */
export function OrderIconSet() {
    return (
        <svg aria-hidden="true" className="hidden">
            {Object.keys(ORDER_STATUS_ICONS).map((status) => (
                <Picture key={status} id={statusIconId(status, false)}><OrderStatusIcon status={status} className={BOARD} /></Picture>
            ))}
            <Picture id={statusIconId("", true)}><OrderStatusIcon status="" isReturn className={BOARD} /></Picture>
            {Object.entries(MARK_ICONS).map(([id, Icon]) => <Picture key={id} id={markIconId(id as PhoneMarkId)}><Icon /></Picture>)}
            {[...AD_GLYPHS, "other"].map((channel) => <Picture key={channel} id={adIconId(channel)}><ChannelGlyph channel={channel} className={BOARD} /></Picture>)}
        </svg>
    );
}

/** One of them, named by a field of the first text; nothing until then. */
export function FirstIcon({ field, className }: { field: string; className: string }) {
    return (
        <svg aria-hidden="true" className={cn("shrink-0 has-[use:not([href])]:hidden", className)}>
            <use data-line={field} data-into="href" suppressHydrationWarning />
        </svg>
    );
}
