"use client";

import { useLayoutEffect, useRef } from "react";
import { formatCount, parseWholeNumber } from "@/lib/utils";

export interface IqdInputProps {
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
    onBlur?: () => void;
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

/** A digit as typed: Western, Arabic-Indic or Persian. */
const DIGIT = /[0-9\u0660-\u0669\u06F0-\u06F9]/;

/** The one number in a pasted price («25,000 د.ع», «السعر ٢٥.٠٠٠ دينار»); null when there is none, or more than one. */
function pastedAmount(text: string): number | null {
    const numbers = text.match(/[0-9\u0660-\u0669\u06F0-\u06F9]+(?:[.,\u066C][0-9\u0660-\u0669\u06F0-\u06F9]{3})*/g) ?? [];
    return numbers.length === 1 ? parseWholeNumber(numbers[0].replace(/\./g, "")) : null;
}

/**
 * Whole dinars, with thousands separators while typing too: «45000» and
 * «4500» were hard to tell apart in a big price. The caret stays after the
 * same digit when a comma comes or goes.
 */
export function IqdInput({ value, onChange, className, id, "aria-label": ariaLabel, "aria-describedby": describedBy, "aria-invalid": invalid, "aria-required": required, autoWidth = false, placeholder = "0", onBlur }: IqdInputProps) {
    const ref = useRef<HTMLInputElement>(null);
    // How many digits sat before the caret at the last keystroke; the caret goes back after them.
    const caretDigits = useRef<number | null>(null);
    const shown = value ? formatCount(value) : "";
    useLayoutEffect(() => {
        const el = ref.current;
        const want = caretDigits.current;
        caretDigits.current = null;
        if (!el || want === null || document.activeElement !== el) return;
        let i = 0;
        for (let seen = 0; i < el.value.length && seen < want; i++) if (DIGIT.test(el.value[i])) seen++;
        el.setSelectionRange(i, i);
    }, [shown]);
    return (
        <input
            ref={ref}
            id={id}
            type="text"
            inputMode="numeric"
            dir="ltr"
            value={shown}
            placeholder={placeholder}
            onBlur={onBlur}
            aria-label={ariaLabel}
            aria-describedby={describedBy}
            aria-invalid={invalid}
            aria-required={required}
            // Empty, it is as wide as its placeholder, so the unit sits right after it; the box around it is the target.
            style={autoWidth ? { width: fitWidth(shown || placeholder) } : undefined}
            onPaste={(e) => {
                const text = e.clipboardData.getData("text");
                const amount = pastedAmount(text);
                // A plain number pastes as usual; with words around it, only the number goes in.
                if (amount === null || parseWholeNumber(text) !== null) return;
                e.preventDefault();
                onChange(amount);
            }}
            onChange={(e) => {
                const raw = e.target.value;
                const next = raw.trim() ? parseWholeNumber(raw) : 0;
                // A letter typed by mistake changes nothing (it used to clear the whole price).
                if (next === null) return;
                caretDigits.current = [...raw.slice(0, e.target.selectionStart ?? raw.length)].filter((c) => DIGIT.test(c)).length;
                onChange(next);
            }}
            className={className}
        />
    );
}
