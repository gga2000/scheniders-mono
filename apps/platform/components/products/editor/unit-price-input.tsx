"use client";

import { useState } from "react";
import { priceForStep, pricePerUnit, type SoldBy } from "@scheniders/shared";
import { IqdInput, type IqdInputProps } from "./iqd-input";

interface UnitPriceInputProps extends IqdInputProps {
    /** What the product is sold by; null = the piece. */
    by: SoldBy | null;
}

/**
 * A price kept for the smallest amount and typed for the whole kilo. The
 * number stays as typed until the box is left: worked back from the kept one
 * at every key it changed under the fingers, and 12,000 became 4,000 (the «1»
 * is a quarter dinar for 250 g, kept as nothing).
 */
export function UnitPriceInput({ by, value, onChange, onBlur, ...rest }: UnitPriceInputProps) {
    const [typed, setTyped] = useState<number | null>(null);
    if (!by) return <IqdInput {...rest} value={value} onChange={onChange} onBlur={onBlur} />;
    return (
        <IqdInput
            {...rest}
            value={typed !== null && priceForStep(typed, by.step) === value ? typed : pricePerUnit(value, by.step)}
            onChange={(price) => {
                setTyped(price);
                onChange(priceForStep(price, by.step));
            }}
            onBlur={() => {
                setTyped(null);
                onBlur?.();
            }}
        />
    );
}
