"use client";

import { useLayoutEffect, useRef, type ChangeEvent, type InputHTMLAttributes } from "react";
import { toLatinDigits } from "@scheniders/shared";
import { formatCount } from "@/lib/utils";

const MOST = 999_999_999;

interface AmountFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type" | "inputMode" | "autoComplete"> {
    /** 0 shows as an empty field. */
    value: number;
    onAmount: (value: number) => void;
}

/** Whole dinars, typed with any digits and shown with their commas; the cursor stays where the person is typing. */
export function AmountField({ value, onAmount, ...field }: AmountFieldProps) {
    const input = useRef<HTMLInputElement>(null);
    const digitsAfter = useRef<number | null>(null);
    const text = value ? formatCount(value) : "";

    useLayoutEffect(() => {
        const after = digitsAfter.current;
        const el = input.current;
        if (after === null || !el || document.activeElement !== el) return;
        digitsAfter.current = null;
        let at = el.value.length;
        for (let left = after; left > 0 && at > 0; at--) if (/\d/.test(el.value[at - 1])) left--;
        el.setSelectionRange(at, at);
    });

    const change = (event: ChangeEvent<HTMLInputElement>) => {
        const typed = toLatinDigits(event.target.value);
        digitsAfter.current = typed.slice(event.target.selectionEnd ?? typed.length).replace(/\D/g, "").length;
        onAmount(Math.min(MOST, Number(typed.replace(/\D/g, "")) || 0));
    };

    return <input {...field} ref={input} type="text" inputMode="numeric" autoComplete="off" value={text} onChange={change} />;
}
