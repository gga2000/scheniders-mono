"use client";

import { useState } from "react";
import { Input } from "@scheniders/ui/input";
import { readTypedAmount } from "../order-window/order-window-total";

/**
 * The phone form's total. What is typed is held until the box is left (or
 * Enter), then taken as what the customer pays: read key by key, a half-typed
 * number passed the shop's free delivery amount and moved the delivery, and
 * the total with it, under the next key.
 */
export function CreateOrderTotalInput({ total, onTotal, label }: { total: number; onTotal: (typed: number) => void; label: string }) {
    const [draft, setDraft] = useState<string | null>(null);
    const take = () => {
        if (draft === null) return;
        const typed = readTypedAmount(draft);
        setDraft(null);
        if (typed !== null && typed !== total) onTotal(typed);
    };
    return (
        <Input
            type="number"
            inputMode="numeric"
            min="0"
            value={draft ?? total}
            aria-label={label}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={take}
            onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                take();
            }}
            className="w-24 h-7 rounded-md border-[var(--card-border)] bg-white text-xs font-mono text-right font-bold text-green-700"
        />
    );
}
