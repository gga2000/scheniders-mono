import type { Locale } from "date-fns";
import { ar } from "date-fns/locale";

/** Month names as Iraqis say them, January first («كانون الثاني» … «كانون الأول»). */
export const IRAQI_MONTHS = [
    "كانون الثاني", "شباط", "آذار", "نيسان", "أيار", "حزيران",
    "تموز", "آب", "أيلول", "تشرين الأول", "تشرين الثاني", "كانون الأول",
] as const;

/**
 * date-fns Arabic with Iraqi month names. date-fns ships no ar-IQ locale, and
 * its `ar` names months the Egyptian way («نوفمبر»), while the rest of the app
 * (Intl "ar-IQ", invoices, reports) says «تشرين الثاني». Every width gets the
 * full name: the Iraqi months have no short form.
 */
export const arIQ: Locale = {
    ...ar,
    code: "ar-IQ",
    localize: {
        ...ar.localize,
        month: (month) => IRAQI_MONTHS[month],
    },
};
