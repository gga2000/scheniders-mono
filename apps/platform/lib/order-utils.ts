import type { OrderItem } from "./supabase";
import type { DeliverySlot } from "./orders/delivery-slot";
import type { Order } from "@/types/order";
import { normalizeIraqiMobile, toLatinDigits } from "@scheniders/shared";

/**
 * Generate a unique order ID in the format LF-XXX-YYYY
 * LF = LightFunnels (for consistency)
 * XXX = Sequential number
 * YYYY = Year
 */
export function generateOrderId(): string {
    const year = new Date().getFullYear();
    const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    const timestamp = Date.now().toString().slice(-3);

    return `LF-${random}${timestamp}-${year}`;
}


/** Why a phone that is there is not an Iraqi mobile (validatePhoneDetailed's reasons). */
export const PHONE_ISSUES = ['too_short', 'too_long', 'invalid_prefix', 'invalid_format'] as const;
export type PhoneIssue = (typeof PHONE_ISSUES)[number];

/**
 * Phone validation result with detailed error information
 */
export interface PhoneValidationResult {
    isValid: boolean;
    formattedNumber: string;
    error?: 'missing' | PhoneIssue;
    errorMessage?: string;
    errorMessageAr?: string;
}

/**
 * Validate Iraqi phone number with detailed error detection
 */
export function validatePhoneDetailed(phone: string | undefined | null): PhoneValidationResult {
    // Missing phone
    if (!phone || phone.trim() === '') {
        return {
            isValid: false,
            formattedNumber: '',
            error: 'missing',
            errorMessage: 'Phone number is missing',
            errorMessageAr: 'ماكو رقم موبايل',
        };
    }

    // Convert Arabic numerals to English numerals
    let cleaned = phone.replace(/[٠-٩]/g, (d) => (d.charCodeAt(0) - 1632).toString());

    // Remove all non-digit and non-plus characters (handles invisible chars, dots, etc.)
    cleaned = cleaned.replace(/[^\d+]/g, '');

    // Normalize: convert +964 or 964 prefix to 0
    if (cleaned.startsWith('+964')) {
        cleaned = '0' + cleaned.substring(4);
    } else if (cleaned.startsWith('964') && cleaned.length > 10) {
        cleaned = '0' + cleaned.substring(3);
    }

    // Read 00964… and the zero-less 7XXXXXXXXX form as a local 07… number, the
    // same way formatPhoneGrouped shows them. LightFunnels stores whatever the
    // customer typed, so "7714388144" reached the card displayed as
    // "0771 438 8144" yet flagged red as not starting with 07.
    if (cleaned.startsWith('00964')) cleaned = '0' + cleaned.substring(5);
    if (/^7\d{9}$/.test(cleaned)) cleaned = '0' + cleaned;

    // Check if it starts with valid Iraqi mobile prefix (07)
    if (!cleaned.startsWith('07')) {
        return {
            isValid: false,
            formattedNumber: cleaned,
            error: 'invalid_prefix',
            errorMessage: 'Phone must start with 07',
            errorMessageAr: 'لازم الرقم يبدي بـ 07',
        };
    }

    // Check length (Iraqi mobile: 11 digits starting with 07)
    if (cleaned.length < 11) {
        const missing = 11 - cleaned.length;
        return {
            isValid: false,
            formattedNumber: cleaned,
            error: 'too_short',
            errorMessage: `Phone number is ${missing} digit${missing > 1 ? 's' : ''} short`,
            errorMessageAr: `رقم الموبايل ناقص ${missing} ${missing > 1 ? 'أرقام' : 'رقم'}`,
        };
    }

    if (cleaned.length > 11) {
        const extra = cleaned.length - 11;
        return {
            isValid: false,
            formattedNumber: cleaned,
            error: 'too_long',
            errorMessage: `Phone number has ${extra} extra digit${extra > 1 ? 's' : ''}`,
            errorMessageAr: `رقم الموبايل زايد ${extra} ${extra > 1 ? 'أرقام' : 'رقم'}`,
        };
    }

    // Check if all characters are digits
    if (!/^\d+$/.test(cleaned)) {
        return {
            isValid: false,
            formattedNumber: cleaned,
            error: 'invalid_format',
            errorMessage: 'Phone contains invalid characters',
            errorMessageAr: 'رقم الموبايل بيه حروف أو رموز. اكتب أرقام بس.',
        };
    }

    // Valid phone
    return {
        isValid: true,
        formattedNumber: cleaned,
    };
}

/**
 * What is wrong with a phone, by the rule New Order and OrderSchema use
 * (validatePhoneDetailed); null when it is an Iraqi mobile, or when there is
 * no phone at all (whether one is needed is the form's call).
 */
export function phoneIssue(phone: string): PhoneIssue | null {
    const { error } = validatePhoneDetailed(phone);
    return error === undefined || error === 'missing' ? null : error;
}

/**
 * Format phone number to Iraqi display format (07XXXXXXXXX)
 * Removes country code if present
 */
export function formatPhoneForDisplay(phone: string | undefined | null): string {
    if (!phone) return '';

    // Convert Arabic numerals to English numerals
    let cleaned = phone.replace(/[٠-٩]/g, (d) => (d.charCodeAt(0) - 1632).toString());

    cleaned = cleaned.replace(/[^\d+]/g, '');

    // Remove +964 or 964 prefix
    if (cleaned.startsWith('+964')) {
        cleaned = '0' + cleaned.substring(4);
    } else if (cleaned.startsWith('964') && cleaned.length > 10) {
        cleaned = '0' + cleaned.substring(3);
    }

    return cleaned;
}

/** "07801234567" -> "0780 123 4567". Caller guarantees an 11-digit local mobile. */
function groupLocalMobile(local: string): string {
    return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`;
}

/**
 * Group an Iraqi mobile into 4-3-4 for on-screen reading: 07801234567 -> "0780 123 4567".
 * Builds on formatPhoneForDisplay (+964 / 964 / Arabic digits), and additionally reads
 * 00964… and the zero-less 7XXXXXXXXX form as a local 07… number.
 * Anything that is not an Iraqi mobile (short, foreign, landline) is returned in its
 * formatPhoneForDisplay form, ungrouped.
 *
 * Display only — tel:/WhatsApp/clipboard must keep using raw digits.
 */
export function formatPhoneGrouped(phone: string | undefined | null): string {
    let cleaned = formatPhoneForDisplay(phone);
    if (cleaned.startsWith('00964')) cleaned = '0' + cleaned.substring(5);
    if (/^7\d{9}$/.test(cleaned)) cleaned = '0' + cleaned;
    if (/^07\d{9}$/.test(cleaned)) return groupLocalMobile(cleaned);
    return formatPhoneForDisplay(phone);
}

/**
 * Progressive 4-3-4 grouping for a phone <input> while the user types:
 * "0780" -> "0780", "07801" -> "0780 1", "07801234567" -> "0780 123 4567".
 * Only a pure run of up to 11 digits beginning with 0 is grouped; anything else
 * (+964…, 964…, letters, overlong) is shown exactly as typed so nothing the user
 * entered is hidden or rewritten. Pair with unformatPhoneInput.
 */
export function formatPhoneInput(raw: string | undefined | null): string {
    if (!raw) return '';
    if (!/^[0٠۰][0-9٠-٩۰-۹]{0,10}$/.test(raw)) return raw;
    if (raw.length <= 4) return raw;
    if (raw.length <= 7) return `${raw.slice(0, 4)} ${raw.slice(4)}`;
    return `${raw.slice(0, 4)} ${raw.slice(4, 7)} ${raw.slice(7)}`;
}

/**
 * Inverse of formatPhoneInput: strips the whitespace the mask (or a paste) put in,
 * leaving the value that is stored in form state and normalized on submit as before.
 */
export function unformatPhoneInput(display: string): string {
    return display.replace(/\s/g, '');
}

/**
 * Phone as typed -> the stored local form 07XXXXXXXXX. Accepts Arabic and
 * Persian digits, +964 / 00964 / 964, and a missing leading 0 (the shared
 * Iraqi-mobile rule). Input that is not an Iraqi mobile comes back as its
 * digits, so the form can still show it and call it invalid.
 */
export function normalizeIraqiPhone(phone: string): string {
    if (!phone) return '';
    const digits = toLatinDigits(phone).replace(/\D/g, '');
    return normalizeIraqiMobile(digits) ?? digits;
}

/**
 * Normalize phone number for search comparison
 * Strips all formatting, country codes, and leading zeros to enable
 * matching regardless of format (e.g., 07735441316 will match 7735441316)
 */
export function normalizePhoneForSearch(phone: string | undefined | null): string {
    if (!phone) return '';

    // Convert Arabic numerals to English numerals
    let cleaned = phone.replace(/[٠-٩]/g, (d) => (d.charCodeAt(0) - 1632).toString());

    // Remove all non-digit characters
    cleaned = cleaned.replace(/\D/g, '');

    // Remove the international access code so 00964... reduces to 964... and the
    // country-code strip below can see it. Without this, 00964 lost only one
    // leading zero and kept the 964, so it never matched a stored number.
    // A local Iraqi number never begins 00, so this cannot eat a real prefix.
    if (cleaned.startsWith('00')) {
        cleaned = cleaned.substring(2);
    }

    // Remove +964 or 964 prefix
    if (cleaned.startsWith('964')) {
        cleaned = cleaned.substring(3);
    }

    // Remove leading zero (Iraqi mobile numbers start with 07)
    if (cleaned.startsWith('0')) {
        cleaned = cleaned.substring(1);
    }

    return cleaned;
}


/**
 * Calculate total price from items array
 */
export function calculateTotal(items: OrderItem[]): number {
    // Items come from a jsonb column, so price and quantity can arrive as
    // strings. Coerce explicitly rather than relying on `*` doing it, and treat
    // a missing or unparseable value as 0 so one bad line cannot turn the whole
    // total into NaN.
    return items.reduce((sum, item) => {
        const price = Number(item?.price) || 0;
        const quantity = Number(item?.quantity) || 0;
        return sum + price * quantity;
    }, 0);
}

/**
 * Validate order form data
 */
export interface OrderFormData {
    customer_name: string;
    phone: string;
    city?: string;
    governorate_code?: string;
    address_details?: string;
    items: OrderItem[];
    notes?: string;
    internal_notes?: string;
    delivery_slot?: DeliverySlot;
    is_gift?: boolean;
    payment_status?: 'cod' | 'prepaid' | 'partial';
    /** The Prime district picked under the governorate (Prime-linked stores only). */
    prime_district?: Order["prime_district"];
}

/**
 * Create an empty order form with default values
 */
export function createEmptyOrderForm(): OrderFormData {
    return {
        customer_name: "",
        phone: "",
        city: "",
        governorate_code: "",
        address_details: "",
        items: [{ name: "", quantity: 1, price: 0 }],
        notes: "",
        delivery_slot: undefined,
        is_gift: false,
        payment_status: "cod",
    };
}

export interface ValidationErrors {
    customer_name?: string;
    phone?: string;
    items?: string;
    [key: string]: string | undefined;
}


/**
 * Format phone number to Iraqi standard
 * Converts to +9647XXXXXXXX format
 */
export function formatPhoneToStandard(phone: string): string {
    // Convert Arabic numerals to English numerals
    let cleaned = phone.replace(/[٠-٩]/g, (d) => (d.charCodeAt(0) - 1632).toString());

    cleaned = cleaned.replace(/[^\d+]/g, '');

    // If starts with 07, replace with +9647
    if (cleaned.startsWith('07')) {
        return '+964' + cleaned.substring(1);
    }

    // If starts with 9647, add +
    if (cleaned.startsWith('9647')) {
        return '+' + cleaned;
    }

    // Otherwise return as is
    return cleaned;
}
