import type { PhoneMarkId } from "@/lib/orders/phone-marks";

/*
 * Names of the pictures on a phone's order card, in the set its loading page
 * draws once (components/mobile/orders/order-icon-set.tsx). The first text
 * (lib/boot/first-phone-orders.ts) can carry a name, never a picture.
 */

/** The ad networks with a picture of their own; the others share one. */
export const AD_GLYPHS = ["facebook", "instagram", "tiktok"] as const;

export const statusIconId = (status: string, isReturn: boolean) => `icon-status-${isReturn ? "return" : status}`;
export const markIconId = (id: PhoneMarkId) => `icon-mark-${id}`;
export const adIconId = (channel: string) => `icon-ad-${AD_GLYPHS.some((known) => known === channel) ? channel : "other"}`;
