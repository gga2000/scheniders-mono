"use client";

import { useState, type InputHTMLAttributes } from "react";
import { toLatinDigits } from "@scheniders/shared";
import type { BillCurrency } from "@/lib/wholesale/landed";
import { cn } from "@/lib/utils";
import { AmountField } from "./amount-field";

const MOST = 9_999_999;

interface DollarFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type" | "inputMode" | "autoComplete"> {
    /** 0 shows as an empty field. */
    value: number;
    onAmount: (value: number) => void;
    /** How many digits after the point; the price of one piece can have three. */
    cents?: number;
}

/** What was typed, as a number with one point: any digits, and the Arabic point too. */
function readDollars(typed: string, cents: number): { text: string; value: number } {
    const [whole, ...rest] = toLatinDigits(typed).replace(/٫/g, ".").replace(/[^\d.]/g, "").split(".");
    const text = rest.length ? `${whole}.${rest.join("").slice(0, cents)}` : whole;
    return { text, value: Math.min(MOST, Number(text) || 0) };
}

/** Dollars with their cents. While it is written it stays as typed; after that it stands with its commas. */
export function DollarField({ value, onAmount, cents = 2, className, onBlur, ...field }: DollarFieldProps) {
    const [typed, setTyped] = useState<string | null>(null);
    return (
        <span className={cn("flex items-center gap-1", className)} dir="ltr">
            <span aria-hidden="true" className="opacity-55">$</span>
            <input
                {...field} type="text" inputMode="decimal" autoComplete="off"
                value={typed ?? (value ? value.toLocaleString("en-US", { maximumFractionDigits: cents }) : "")}
                onChange={(e) => {
                    const { text, value: next } = readDollars(e.target.value, cents);
                    setTyped(text);
                    onAmount(next);
                }}
                onBlur={(e) => { setTyped(null); onBlur?.(e); }}
                className="w-full min-w-0 bg-transparent text-right outline-none placeholder:font-medium placeholder:text-muted-foreground"
            />
        </span>
    );
}

/** An amount in the bill's own money. */
export function BillField({ currency, cents, className, ...field }: DollarFieldProps & { currency: BillCurrency }) {
    if (currency === "usd") return <DollarField {...field} cents={cents} className={cn("focus-within:border-foreground/60", className)} />;
    return <AmountField {...field} className={cn("text-right", className)} />;
}
