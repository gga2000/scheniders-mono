import type { I18nString } from "@scheniders/shared";
import type { BusinessTypeId } from "@/lib/business-types";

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

/** One ready template, as the film beside the form shows it. */
export interface SignupTemplate {
    id: string;
    /** The colour behind its picture until that is here. */
    ground: string;
    /** Its home page's first screen, on a phone, and the same page further down. */
    picture: string;
    long_picture: string;
}

/** lib/signup-templates.ts picks them on the server. */
export interface SignupTemplates {
    /** For each kind of shop, the ones drawn for it first. */
    byTrade: Readonly<Partial<Record<BusinessTypeId, SignupTemplate[]>>>;
    /** Some of every kind. */
    wall: SignupTemplate[];
    /** How many there are in all. */
    count: number;
}

/** The first question usefermi.com's sheet has not asked yet. */
export function firstSignupStep(handover: { sells: readonly string[]; name: string }): SignupStep {
    if (handover.sells.length === 0) return "sells";
    return handover.name === "" ? "shop" : "account";
}
