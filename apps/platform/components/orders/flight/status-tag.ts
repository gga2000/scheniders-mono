// The small tag an order travels as: its status's own sign and colour with the
// customer's name, as the status chips draw them.

import { getStatusBadgeStyle } from "@/lib/order-format-utils";
import { isOrderChipId, type OrderChipId } from "@/lib/orders/order-chips";
import { cn } from "@/lib/utils";
import type { OrderStatus } from "@/types/order";

export interface Point {
    x: number;
    y: number;
}

/** The chip an order of this status is counted on, if it has one. */
export function chipOf(status: OrderStatus): OrderChipId | null {
    // A return awaiting pickup is confirmed work (ORDER_CHIP_PREDICATES).
    if (status === "return_pending") return "confirmed";
    return isOrderChipId(status) ? status : null;
}

/** The status's chip, or «المزيد» while the chip is folded under it. */
export function chipOnScreen(chip: OrderChipId | null): HTMLElement | null {
    if (!chip) return null;
    const wanted = document.querySelector<HTMLElement>(`[data-chip="${chip}"]`);
    if (wanted && wanted.offsetWidth > 0) return wanted;
    const more = document.querySelector<HTMLElement>('[aria-controls="orders-status-more"]');
    return more && more.offsetWidth > 0 ? more : null;
}

export function centreOf(element: HTMLElement): Point {
    const { x, y, width, height } = element.getBoundingClientRect();
    return { x: x + width / 2, y: y + height / 2 };
}

/** `across` and `up` each carry one direction of the way; `face` is what is seen, centred on their point. */
export function tagFor(status: OrderStatus, name: string) {
    const across = document.createElement("div");
    const up = document.createElement("div");
    const face = document.createElement("div");
    across.style.cssText = up.style.cssText = "position:absolute;left:0;top:0;will-change:transform";
    face.className = cn(
        "absolute flex max-w-60 items-center gap-2 rounded-full px-4 py-2 text-sm font-bold whitespace-nowrap will-change-transform",
        getStatusBadgeStyle(status),
        "border-0 ring-0 shadow-[0_8px_20px_-6px_rgb(0_0_0/0.28)]",
    );
    const sign = document.querySelector(`[data-chip="${chipOf(status)}"] svg`)?.cloneNode(true);
    if (sign) face.append(sign);
    const words = document.createElement("span");
    words.className = "truncate";
    words.textContent = name;
    face.append(words);
    up.append(face);
    across.append(up);
    return { across, up, face };
}
