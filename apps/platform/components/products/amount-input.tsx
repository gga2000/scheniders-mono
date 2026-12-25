"use client";

import { useState, type InputHTMLAttributes } from "react";
import { amountOf, stepsFor } from "@scheniders/shared";
import { latinDigits } from "@/lib/utils";

interface AmountInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "onFocus" | "type"> {
    /** How many of the smallest amount. */
    steps: number;
    /** The smallest amount in the unit: 0.25 of a kilo. */
    step: number;
    onSteps: (steps: number) => void;
}

/**
 * A count typed as an amount (1.5 kg) for a product sold by the kilo: the
 * text stays as typed while the box is in use («1.» must not snap to «1»),
 * and every change stores whole steps.
 */
export function AmountInput({ steps, step, onSteps, onBlur, ...rest }: AmountInputProps) {
    const [text, setText] = useState<string | null>(null);
    const shown = steps === 0 ? "" : String(amountOf(steps, step));
    return (
        <input
            {...rest}
            type="text"
            inputMode="decimal"
            value={text ?? shown}
            onFocus={() => setText(shown)}
            onBlur={(e) => {
                setText(null);
                onBlur?.(e);
            }}
            onChange={(e) => {
                const raw = latinDigits(e.target.value).replace(/[,٫]/, ".").replace(/[^0-9.]/g, "");
                setText(raw);
                const n = Number(raw);
                if (raw === "" || Number.isFinite(n)) onSteps(raw === "" ? 0 : stepsFor(n, step));
            }}
        />
    );
}
