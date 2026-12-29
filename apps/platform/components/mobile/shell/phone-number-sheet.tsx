"use client";

import { Delete } from "lucide-react";
import { useState, type ReactNode } from "react";
import { balooDigits } from "@/app/fonts/baloo";
import { useLanguage } from "@/hooks/use-language";
import { cn, formatCount } from "@/lib/utils";
import { BIG_DIGITS } from "./phone-look";
import { PhoneSheet } from "./phone-sheet";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
const KEY = "grid h-[58px] touch-manipulation select-none place-items-center rounded-[18px] bg-foreground/[0.06] text-[26px] font-bold leading-none text-foreground active:bg-foreground/[0.16]";

interface PhoneNumberPadProps {
    /** What stands there now: the first key typed replaces it, the delete key shortens it. */
    value: number;
    /** After the number; the currency when not said. */
    unit?: string;
    /** How many digits it may hold. */
    digits?: number;
    /** The highest it may be: typing past it stays there. */
    max?: number;
    /** A «000» key, for money. */
    thousands?: boolean;
    /** Said under the number as it stands so far: what it comes to. */
    hint?: (value: number) => ReactNode;
    onDone: (value: number) => void;
}

/** Big keys under one big number. The phone's own keyboard would cover half the order and bring a full stop, a minus and a space along. */
export function PhoneNumberPad({ value, unit, digits = 9, max, thousands = false, hint, onDone }: PhoneNumberPadProps) {
    const { t } = useLanguage();
    /** Null until a key is pressed. */
    const [typed, setTyped] = useState<string | null>(null);
    const number = Math.min(typed === null ? value : Number(typed), max ?? Infinity);

    const press = (key: string) => {
        const next = `${typed ?? ""}${key}`;
        if (next.length <= digits) setTyped(String(Math.min(Number(next), max ?? Infinity)));
    };

    return (
        <>
            <div className="flex min-h-[116px] flex-col items-center justify-center pb-3 text-center">
                <p role="status" className="flex items-baseline gap-2">
                    <span className={cn(BIG_DIGITS, "rounded-[14px] px-2.5 text-[48px] font-bold leading-[1.15] tracking-tight", typed === null && value > 0 && "bg-foreground/[0.08]")} data-testid="phone-number-value">
                        {formatCount(number)}
                    </span>
                    <span className="text-[18px] font-bold text-[var(--foreground-muted)]">{unit ?? t("common.iqd")}</span>
                </p>
                {hint && <div className="mt-1 min-h-[22px] text-[15px] font-medium leading-snug text-[var(--foreground-muted)]">{hint(number)}</div>}
            </div>
            {/* Keys read left to right in every language, as on the phone itself. */}
            <div dir="ltr" className={cn(BIG_DIGITS, "grid grid-cols-3 gap-2")}>
                {KEYS.map((key) => <button key={key} type="button" onClick={() => press(key)} className={KEY}>{key}</button>)}
                {thousands ? <button type="button" onClick={() => press("000")} className={cn(KEY, "text-[21px]")}>000</button> : <span />}
                <button type="button" onClick={() => press("0")} className={KEY}>0</button>
                <button type="button" onClick={() => setTyped(String(number).slice(0, -1) || "0")} aria-label={t("phone.number.delete")} className={KEY}>
                    <Delete className="h-6 w-6" aria-hidden="true" />
                </button>
            </div>
            <button type="button" onClick={() => onDone(number)} className="mt-3 min-h-[60px] w-full rounded-[22px] bg-foreground text-[19px] font-extrabold text-background active:scale-[0.99]" data-testid="phone-number-done">
                {t("phone.number.done")}
            </button>
        </>
    );
}

interface PhoneNumberSheetProps extends PhoneNumberPadProps {
    open: boolean;
    onClose: () => void;
    title: string;
    /** Which kind of number is being typed, where there is a choice of kinds: another kind starts over. */
    kind?: string;
    /** Over the number: the choice of kinds. */
    children?: ReactNode;
}

/** One number, typed with big keys: a price, how many, what the customer pays. It counts only once «تمام» is pressed. */
export function PhoneNumberSheet({ open, onClose, title, kind, onDone, children, ...pad }: PhoneNumberSheetProps) {
    return (
        <PhoneSheet open={open} onClose={onClose} title={title} className={balooDigits.variable} data-testid="phone-number-sheet">
            {children}
            <PhoneNumberPad key={kind} {...pad} onDone={(value) => { onClose(); onDone(value); }} />
        </PhoneSheet>
    );
}
