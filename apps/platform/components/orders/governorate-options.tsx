"use client";

import { getGovernorateSelectOptions } from "@/lib/address-validator";
import { useLanguage } from "@/hooks/use-language";

/**
 * Governorate <option>s shared by the new-order and edit-order modals and the
 * dispatch desk's fix row: the name with its capital in the reader's language
 * («ذي قار (الناصرية)», "Dhi Qar (Nasiriyah)"), Baghdad and Basra first, value
 * = the Arabic name (what `orders.city` stores). Render inside a <select> after
 * its placeholder option.
 */
export function GovernorateOptions() {
    const { language } = useLanguage();
    return (
        <>
            {getGovernorateSelectOptions(language).map((option) => (
                <option key={option.code} value={option.value}>
                    {option.label}
                </option>
            ))}
        </>
    );
}
