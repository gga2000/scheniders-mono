import { getStatusBadgeStyle, getStatusColor } from "@/lib/order-format-utils";
import type { OrderStatus } from "@/types/order";

/**
 * The liquid's colour for a status and the colour of the picture in it, read
 * from the page's own styles. Light: the status's badge. Dark: badges are nearly
 * black there, so it is the strong colour of the card's edge, dimmed.
 */
export function statusLook(status: OrderStatus): { fill: string; ink: string } {
    const dark = document.documentElement.classList.contains("dark");
    const sample = document.createElement("span");
    sample.className = dark ? getStatusColor(status) : getStatusBadgeStyle(status);
    if (dark) sample.dataset.statusEdge = status;
    sample.style.cssText = "position:fixed;visibility:hidden;transition:none";
    document.body.append(sample);
    const style = getComputedStyle(sample);
    const edge = style.getPropertyValue("--edge") || style.backgroundColor;
    const look = dark ? { fill: `color-mix(in srgb, ${edge} 58%, #141414)`, ink: "#fff" } : { fill: style.backgroundColor, ink: style.color };
    sample.remove();
    return look;
}
