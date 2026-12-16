"use client";

import { useMemo, useState } from "react";
import { CustomerRowCard } from "@/components/customers/row-card/customer-row-card";
import type { PaginatedCustomer } from "@/hooks/use-paginated-customers";
import { useLanguage } from "@/hooks/use-language";
import type { RiskLevel, ValueTier } from "@/lib/customer-reliability";
import type { TrustTier } from "@/types/customer";

interface Person {
    n: 1 | 2 | 3 | 4;
    delivered: number;
    returned: number;
    refused: number;
    spent: number;
    score: number;
    trust: TrustTier;
    value: ValueTier;
    risk: RiskLevel;
    /** Days since the last order, and since the first. */
    lastDays: number;
    firstDays: number;
}

/** A VIP, a regular, one who sent a parcel back, one who refuses at the door. */
const PEOPLE: readonly Person[] = [
    { n: 1, delivered: 7, returned: 0, refused: 0, spent: 245_000, score: 96, trust: "platinum", value: "vip", risk: "clean", lastDays: 2, firstDays: 140 },
    { n: 2, delivered: 3, returned: 0, refused: 0, spent: 89_250, score: 84, trust: "gold", value: "good", risk: "clean", lastDays: 9, firstDays: 75 },
    { n: 3, delivered: 3, returned: 1, refused: 0, spent: 126_000, score: 68, trust: "silver", value: "good", risk: "caution", lastDays: 31, firstDays: 120 },
    { n: 4, delivered: 1, returned: 0, refused: 2, spent: 35_000, score: 31, trust: "risky", value: "newcomer", risk: "high", lastDays: 54, firstDays: 90 },
];

const DAY_MS = 86_400_000;

/** An example as the row the real customer card reads. */
function asCustomer(p: Person, t: (key: string) => string, now: number): PaginatedCustomer {
    const total = p.delivered + p.returned + p.refused;
    return {
        phone: `0770000104${p.n}`,
        name: t(`ex.person.${p.n}`),
        has_name: true,
        city: t(`ex.area.${p.n}`),
        governorate: t(`ex.city.${p.n}`),
        total_orders: total,
        total_spent: p.spent,
        last_order_date: new Date(now - p.lastDays * DAY_MS).toISOString(),
        first_order_date: new Date(now - p.firstDays * DAY_MS).toISOString(),
        calculated_status: p.value === "vip" ? "vip" : p.value === "good" ? "regular" : "new",
        is_blacklisted: false,
        total_items: total,
        last_order_status: "delivered",
        trust_score: p.score,
        trust_tier: p.trust,
        delivery_success_rate: Math.round((p.delivered / total) * 100),
        community_avg_rating: 0,
        cancelled_count: 0,
        no_response_count: 0,
        rejected_count: p.refused,
        returned_count: p.returned,
        refund_count: 0,
        completed_count: p.delivered,
        value_tier: p.value,
        risk_level: p.risk,
        severe_count: p.refused,
        recent_severe_count: 0,
        moderate_count: p.returned,
        recent_moderate_count: 0,
    };
}

const noop = (): void => undefined;

/**
 * The Customers page when a shop is running, drawn with the very card the
 * Customers page uses (Ali, 16 Dec: "accurate to what we already have").
 * Pictures only: the cards cannot be clicked or focused.
 */
export function ExampleCustomers() {
    const { t } = useLanguage();
    const [now] = useState(() => Date.now());
    const people = useMemo(() => PEOPLE.map((p) => asCustomer(p, t, now)), [t, now]);
    return (
        <div className="pointer-events-none select-none space-y-3" aria-hidden="true" inert data-testid="example-customers">
            {people.map((customer, i) => (
                <div key={customer.phone} className={i === 0 ? "fr-drop" : undefined}>
                    <CustomerRowCard customer={customer} onOpen={noop} onNewOrder={noop} isSelected={false} />
                </div>
            ))}
        </div>
    );
}
