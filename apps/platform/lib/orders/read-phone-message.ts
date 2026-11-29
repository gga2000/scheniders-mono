import { validatePhoneDetailed, type PhoneIssue } from "@/lib/order-utils";

type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** Iraqi mobiles: 07 and nine more digits. */
const MOBILE_DIGITS = 11;

/**
 * The line under a phone that a reader (a chat screenshot, «احجي الطلب»)
 * filled when it is not an Iraqi mobile: what is wrong with it, by the rule
 * New Order checks on create (validatePhoneDetailed), so the merchant fixes it
 * as soon as the form fills instead of being told on save. The phone gives the
 * count of digits missing or extra. Null when there is nothing to say.
 */
export function readPhoneMessage(t: Translate, phone: string, issue: PhoneIssue | null): string | null {
    if (!issue) return null;
    const digits = validatePhoneDetailed(phone).formattedNumber.length;
    if (issue === "too_short" && digits < MOBILE_DIGITS) {
        return t("orders.create.readPhoneShort", { count: MOBILE_DIGITS - digits });
    }
    if (issue === "too_long" && digits > MOBILE_DIGITS) {
        return t("orders.create.readPhoneLong", { count: digits - MOBILE_DIGITS });
    }
    if (issue === "invalid_prefix") return t("orders.create.readPhonePrefix");
    return t("orders.create.readPhoneInvalid");
}
