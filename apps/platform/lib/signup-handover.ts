import { IRAQ_GOVERNORATES, normalizeIraqiMobile, SHOP_NAME_MAX } from "@scheniders/shared";
import { isBusinessTypeId, type BusinessTypeId } from "@/lib/business-types";

/**
 * What usefermi.com's sign-up sheet already asked the owner, handed over in
 * the sign-up link (`?name=`, `?phone=`, `?slug=`, `?sells=`), so the form
 * opens filled in and they are not asked twice.
 */
export interface SignupHandover {
    name: string;
    /** 07XXXXXXXXX, or "" when the link has no usable Iraqi mobile number. */
    phone: string;
    /** The store address chosen there; the form normalises and checks it. */
    slug: string | null;
    /** «شنو تبيع؟» answers, in the order given, unknown ones dropped. */
    sells: BusinessTypeId[];
    /** The governorate's Arabic name, or "". The sheet does not ask it; the form's own answer comes back this way (lib/signup-kept-answers.ts). */
    city: string;
}

export type SearchParams = Record<string, string | string[] | undefined>;

/** A repeated parameter counts by its first value, as URLSearchParams.get reads it. */
export function firstValue(params: SearchParams, key: string): string | null {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value) ?? null;
}

export function readSignupHandover(params: SearchParams): SignupHandover {
    const sells = (firstValue(params, "sells") ?? "").split(",").map((id) => id.trim());
    const city = firstValue(params, "city");
    return {
        name: (firstValue(params, "name") ?? "").trim().slice(0, SHOP_NAME_MAX),
        phone: normalizeIraqiMobile(firstValue(params, "phone")) ?? "",
        slug: firstValue(params, "slug"),
        sells: [...new Set(sells.filter(isBusinessTypeId))],
        city: IRAQ_GOVERNORATES.find((governorate) => governorate.name === city)?.name ?? "",
    };
}
