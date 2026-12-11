"use client";

import { useState } from "react";
import { formatCount, parseWholeNumber } from "@/lib/utils";

interface IqdInputProps {
    value: number;
    onChange: (value: number) => void;
    className?: string;
    id?: string;
    "aria-label"?: string;
    "aria-describedby"?: string;
    "aria-invalid"?: boolean;
    "aria-required"?: boolean;
    /** Grow with the number instead of filling the row, for a price set as big type. */
    autoWidth?: boolean;
    /** Shown while empty (default "0"), e.g. an example price. */
    placeholder?: string;
}

/**
 * As wide as the text it shows: 1ch a digit (tabular figures), about half that for a comma or space,
 * a bit more for a letter (Arabic vowel marks take no room), and a hair for the caret. Measured at
 * 32px: «مثلاً 25,000» is 8.05ch.
 */
function fitWidth(text: string): string {
    const shown = text.replace(/[\u064B-\u065F\u0670]/g, "");
    const digits = shown.replace(/\D/g, "").length;
    const narrow = (shown.match(/[,\s.]/g) ?? []).length;
    const letters = shown.length - digits - narrow;
    return `${digits + narrow * 0.45 + letters * 0.56 + 0.15}ch`;
}

/**
 * Whole dinars. Reads "95,000" while not being edited and plain digits while
 * typing, so a long price is easy to check at a glance.
 */
export function IqdInput({ value, onChange, className, id, "aria-label": ariaLabel, "aria-describedby": describedBy, "aria-invalid": invalid, "aria-required": required, autoWidth = false, placeholder = "0" }: IqdInputProps) {
    const [focused, setFocused] = useState(false);
    const shown = value ? (focused ? String(value) : formatCount(value)) : "";
    return (
        <input
            id={id}
            type="text"
            inputMode="numeric"
            dir="ltr"
            value={shown}
            placeholder={placeholder}
            aria-label={ariaLabel}
            aria-describedby={describedBy}
            aria-invalid={invalid}
            aria-required={required}
            // Empty, it is as wide as its placeholder, so the unit sits right after it; the box around it is the target.
            style={autoWidth ? { width: fitWidth(shown || placeholder) } : undefined}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChange={(e) => onChange(parseWholeNumber(e.target.value) ?? 0)}
            className={className}
        />
    );
}
