"use client";

import { Pencil } from "lucide-react";
import { formatOrderStamp } from "@/components/orders/create-order/order-stamp";
import type { CreateOrderModel } from "@/components/orders/create-order/use-create-order-model";
import { PHONE_INPUT, PhoneField } from "@/components/mobile/shell/phone-field";
import { cn } from "@/lib/utils";

const HOUR_MS = 3_600_000;
/** How far from now each quick pick is. */
const QUICK = { now: 0, hourAgo: -HOUR_MS, yesterday: -24 * HOUR_MS, tomorrow: 24 * HOUR_MS } as const;

const pad = (n: number) => String(n).padStart(2, "0");
/** A moment as the phone's own picker takes it: local, to the minute. */
const localStamp = (at: Date) => `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}T${pad(at.getHours())}:${pad(at.getMinutes())}`;

/** When the order was placed: a quick pick, or the phone's own date and time picker under our own text. A day ahead postpones the order. */
export function NewOrderDate({ m }: { m: CreateOrderModel }) {
    const { t, customCreatedAt, setCustomCreatedAt } = m;
    const placed = new Date(customCreatedAt);
    const quick = (offset: number) => {
        const at = new Date(Date.now() + offset);
        at.setSeconds(0, 0);
        setCustomCreatedAt(at.toISOString());
    };
    return (
        <PhoneField label={t("orders.create.date.label")}>
            <label className={cn(PHONE_INPUT, "relative flex items-center gap-2 tabular-nums")}>
                <bdi dir="ltr">{formatOrderStamp(placed)}</bdi>
                <Pencil className="h-4 w-4 text-[var(--foreground-muted)]" aria-hidden="true" />
                <input
                    type="datetime-local"
                    aria-label={t("orders.create.date.label")}
                    value={localStamp(placed)}
                    onClick={(event) => event.currentTarget.showPicker?.()}
                    onChange={(event) => {
                        const at = new Date(event.target.value);
                        if (!Number.isNaN(at.getTime())) setCustomCreatedAt(at.toISOString());
                    }}
                    className="absolute inset-0 h-full w-full opacity-0"
                />
            </label>
            <div className="flex flex-wrap gap-1.5 px-1.5 pb-3">
                {(Object.keys(QUICK) as (keyof typeof QUICK)[]).map((name) => (
                    <button key={name} type="button" onClick={() => quick(QUICK[name])} className="h-11 rounded-full bg-[var(--card-bg)] px-4 text-[15px] font-bold text-foreground active:scale-[0.97]">{t(`orders.create.date.${name}`)}</button>
                ))}
            </div>
        </PhoneField>
    );
}
