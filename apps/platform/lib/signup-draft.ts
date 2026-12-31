import type { I18nString } from "@scheniders/shared";

/**
 * The sign-up form's four questions: what they sell, the shop's name, the
 * owner's WhatsApp and their own account. The number comes before the account,
 * so that someone who stops at the password can be helped (lib/signup-start.ts).
 */
export const SIGNUP_STEPS = ["sells", "shop", "phone", "account"] as const;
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

/**
 * The first question not answered yet. Someone back from Google has already
 * been past the number: without one, they chose to go on without it.
 */
export function firstSignupStep(handover: { sells: readonly string[]; name: string; phone: string }, backFromGoogle: boolean): SignupStep {
    if (handover.sells.length === 0) return "sells";
    if (handover.name === "") return "shop";
    return handover.phone === "" && !backFromGoogle ? "phone" : "account";
}
