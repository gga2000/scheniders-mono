/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import type { PrimeShipmentView } from "@/lib/prime/chip-state";
import type { PrimeRowFilter } from "@/lib/prime/track";
import type { OrderFilters } from "@/types/order";
import { formatIQD } from "@/lib/utils";

/*
 * Money N-04: the Prime row's cash on the road added Prime's receipt amount
 * for every open parcel, and a parcel where the driver pays the customer
 * carries the 1 IQD placeholder there. Such a parcel now counts 0; the row
 * itself (its label, chips and layout) is unchanged.
 */

const rows = vi.hoisted(() => ({
    orders: [] as Record<string, unknown>[],
    views: new Map<string, PrimeShipmentView>(),
    sets: new Map<PrimeRowFilter, Set<string>>(),
}));

vi.mock("@/components/providers/orders-provider", () => ({
    useOrdersContext: () => ({ filteredOrders: rows.orders, inTransitCounts: { any: rows.orders.length, today: 0 }, countViewFacts: { ready: true } }),
}));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key, language: "en" }) }));
vi.mock("@/hooks/use-prime-link", () => ({ usePrimeConnection: () => ({ connected: true }) }));
vi.mock("@/hooks/use-prime-shipments", () => ({
    usePrimeShipments: () => rows.views,
    usePrimeRowSets: () => ({ sets: rows.sets, readAt: Date.now() }),
}));

import { PrimeTransitRow } from "./prime-transit-row";

afterEach(cleanup);

function view(receiptAmountIqd: number | null): PrimeShipmentView {
    return { receiptAmountIqd, checkedAt: null } as PrimeShipmentView;
}

function cashShown(): string | null | undefined {
    const { container } = render(<PrimeTransitRow filters={{ status: "in_transit" } as OrderFilters} />);
    const label = Array.from(container.querySelectorAll("span")).find((s) => s.firstChild?.textContent === "orders.prime.row.cash");
    return label?.querySelector("b")?.textContent;
}

describe("PrimeTransitRow cash on the road", () => {
    it("counts a sale's receipt and 0 for a refund or a cheaper swap that carries the 1 IQD placeholder", () => {
        rows.orders = [
            { id: "sale", price: 25_000, delivery_fee: 5_000, payment_status: "cod" },
            { id: "refund", price: -20_000, delivery_fee: 0, payment_status: "cod", is_return: true },
            { id: "swap", price: -5_000, delivery_fee: 0, payment_status: "cod", is_replacement: true },
        ];
        rows.views = new Map([
            ["sale", view(30_000)],
            ["refund", view(1)],
            ["swap", view(1)],
        ]);
        rows.sets = new Map([["on_way", new Set(["sale", "refund", "swap"])]]);
        expect(cashShown()).toBe(formatIQD(30_000));
    });
});
