"use client";

// =====================================================================
// ShippingFeeInput — a delivery fee box on Delivery fees
// =====================================================================
// A merchant retyping a fee passes through an empty box, and an empty box
// is no fee. Written, it would drop the rate the fee sits on, with its
// free-delivery threshold and the delivery time it carries, and turn the
// answer the merchant chose into "not set" while they type. So the box
// keeps what is typed while the merchant types and writes only amounts.
// Left empty, it means what `onEmpty` says for that fee, or it shows the
// stored fee again.
// =====================================================================

import { useState } from "react";

/** An input value as a whole, non-negative IQD amount, or undefined when
 *  it is empty or no amount. */
export function iqdAmount(value: string): number | undefined {
    const trimmed = value.trim();
    if (trimmed === "") return undefined;
    const amount = Math.round(Number(trimmed));
    return Number.isFinite(amount) && amount >= 0 ? amount : undefined;
}

export interface ShippingFeeInputProps {
    /** The fee the store holds, undefined for none. */
    fee: number | undefined;
    /** An amount typed, as it is typed. */
    onFee: (fee: number) => void;
    /** The box left empty. Without it an empty box means nothing, and the
     *  box shows the stored fee again. */
    onEmpty?: () => void;
    testId: string;
    placeholder: string;
    className: string;
}

export function ShippingFeeInput({
    fee,
    onFee,
    onEmpty,
    testId,
    placeholder,
    className,
}: ShippingFeeInputProps): React.ReactElement {
    // What the merchant typed, while they type; null shows the stored fee.
    const [typed, setTyped] = useState<string | null>(null);
    return (
        <input
            type="number"
            min={0}
            dir="ltr"
            data-testid={testId}
            value={typed ?? fee ?? ""}
            onChange={(e) => {
                setTyped(e.target.value);
                const amount = iqdAmount(e.target.value);
                if (amount !== undefined) onFee(amount);
            }}
            onBlur={() => {
                if (typed !== null && typed.trim() === "") onEmpty?.();
                setTyped(null);
            }}
            placeholder={placeholder}
            className={className}
        />
    );
}
