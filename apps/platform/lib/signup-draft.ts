import type { I18nString } from "@scheniders/shared";

/** The sign-up form's three questions: what they sell, the shop's name, the owner's own account. */
export const SIGNUP_STEPS = ["sells", "shop", "account"] as const;
export type SignupStep = (typeof SIGNUP_STEPS)[number];

/** What one kind of shop opens on, as the sign-up page draws it (lib/signup-shop-looks.ts builds it on the server). */
export interface ShopLook {
    photo: string;
    headline: I18nString;
    sub: I18nString;
    button: I18nString;
    products: { name: I18nString; price: number; photo: string }[];
}

/** By content pack id. */
export type ShopLooks = Readonly<Record<string, ShopLook>>;

/** The first question usefermi.com's sheet has not asked yet. */
export function firstSignupStep(handover: { sells: readonly string[]; name: string }): SignupStep {
    if (handover.sells.length === 0) return "sells";
    return handover.name === "" ? "shop" : "account";
}
