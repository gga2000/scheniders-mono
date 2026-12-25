"use client";

import { useId, useState } from "react";
import { toLatinDigits } from "@scheniders/shared";
import { useLanguage } from "@/hooks/use-language";
import { cn, formatCount } from "@/lib/utils";
import { FieldError, fieldBox, invalidBox } from "./editor-card";

/** What can be typed on the way to a number, in either script: «1,450», «60.», «٦٠٫٥». Null for anything else. */
function clean(raw: string, signed: boolean): string | null {
    const text = toLatinDigits(raw).replace(/[,٬\s]/g, "").replace("٫", ".");
    return (signed ? /^-?\d*\.?\d*$/ : /^\d*\.?\d*$/).test(text) ? text : null;
}
const numberOf = (text: string): number | null => (/\d/.test(text) ? Number(text) : null);

interface NumberBoxProps {
    value: number | null;
    /** Each number in range as it is typed; null while the box is empty or out of range. */
    onChange: (value: number | null) => void;
    min: number;
    max: number;
    /** What the number counts, after it («سم»). */
    unit?: string;
    label: string;
    id?: string;
    placeholder?: string;
    className?: string;
    onFocus?: () => void;
    onBlur?: () => void;
}

/** A number typed by hand, with its unit. One outside `min` and `max` stays in the box in red, and is not kept. */
export function NumberBox({ value, onChange, min, max, unit, label, id, placeholder, className, onFocus, onBlur }: NumberBoxProps) {
    const { t } = useLanguage();
    const errorId = useId();
    const [focused, setFocused] = useState(false);
    // The box shows what is typed for as long as its number is the one held: a change from outside shows that number.
    const [typed, setTyped] = useState<{ text: string; held: number | null } | null>(null);
    const text = typed && typed.held === value ? typed.text : String(value ?? "");
    const n = numberOf(text);
    // Below the smallest is only wrong once it is left: every number starts small.
    const out = n !== null && (n > max || (n < min && !focused));
    return (
        <div className={className}>
            <div className={cn(fieldBox, out && invalidBox, "h-11 px-3")}>
                <input
                    id={id}
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    dir="ltr"
                    value={text}
                    placeholder={placeholder}
                    aria-label={label}
                    aria-invalid={out}
                    aria-describedby={out ? errorId : undefined}
                    onFocus={() => {
                        setFocused(true);
                        onFocus?.();
                    }}
                    onBlur={() => {
                        setFocused(false);
                        // «60.» and «1,450» read as the number they are.
                        if (n === null || n === value) setTyped(null);
                        onBlur?.();
                    }}
                    onChange={(e) => {
                        const next = clean(e.target.value, min < 0);
                        if (next === null) return;
                        const num = numberOf(next);
                        const held = num !== null && num >= min && num <= max ? num : null;
                        setTyped({ text: next, held });
                        if (held !== value) onChange(held);
                    }}
                    className="w-full min-w-0 bg-transparent text-left text-[15px] tabular-nums text-foreground placeholder:text-[13px] placeholder:text-muted-foreground focus:outline-none"
                />
                {unit && <span className="max-w-[60%] shrink-0 truncate text-[13px] text-muted">{unit}</span>}
            </div>
            {out && <FieldError id={errorId} message={t("productEditor.number.range", { min: formatCount(min), max: formatCount(max) })} />}
        </div>
    );
}
