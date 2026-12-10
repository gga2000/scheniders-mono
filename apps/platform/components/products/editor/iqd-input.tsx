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
}

/** As wide as the number it holds: 1ch a digit (tabular figures), about half that for a comma, and a hair for the caret. */
function fitWidth(shown: string): string {
    // Empty, it is as wide as its "0", so the unit sits right after it; the box around it is the target.
    const digits = shown ? shown.replace(/\D/g, "").length : 1;
    const commas = (shown.match(/,/g) ?? []).length;
    return `${digits + commas * 0.45 + 0.15}ch`;
}

/**
 * Whole dinars. Reads "95,000" while not being edited and plain digits while
 * typing, so a long price is easy to check at a glance.
 */
export function IqdInput({ value, onChange, className, id, "aria-label": ariaLabel, "aria-describedby": describedBy, "aria-invalid": invalid, "aria-required": required, autoWidth = false }: IqdInputProps) {
    const [focused, setFocused] = useState(false);
    const shown = value ? (focused ? String(value) : formatCount(value)) : "";
    return (
        <input
            id={id}
            type="text"
            inputMode="numeric"
            dir="ltr"
            value={shown}
            placeholder="0"
            aria-label={ariaLabel}
            aria-describedby={describedBy}
            aria-invalid={invalid}
            aria-required={required}
            style={autoWidth ? { width: fitWidth(shown) } : undefined}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChange={(e) => onChange(parseWholeNumber(e.target.value) ?? 0)}
            className={className}
        />
    );
}
