/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import type { PriceTestReport } from "@scheniders/shared";

const state = vi.hoisted(() => ({
    can: true,
    report: null as unknown,
}));

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (k: string, v?: Record<string, string | number>) => (v ? `${k} ${Object.values(v).join(" ")}` : k), language: "en" }),
}));
vi.mock("@/hooks/use-permission", () => ({ usePermission: () => ({ can: () => state.can }) }));
vi.mock("@/hooks/use-products-crud", () => ({
    useProductsCrud: () => ({ products: [{ id: "envoy", name: "Envoy", image_url: null }] }),
}));
vi.mock("@/hooks/use-price-tests", () => ({
    usePriceTests: () => ({
        isSuccess: true,
        isError: false,
        data: [{ id: "t1", product_id: "envoy", name: "Envoy price", status: "running", arms: [], started_at: "", stopped_at: null }],
    }),
    usePriceTestReport: () => ({ data: state.report, isError: false }),
}));
vi.mock("next/link", () => ({
    default: ({ href, children, ...rest }: { href: string; children: React.ReactNode } & Record<string, unknown>) => (
        <a href={href} {...rest}>
            {children}
        </a>
    ),
}));

import { PriceTestPage } from "./price-test-page";

function report(daysAgo: number, aOrders: number, bOrders: number): PriceTestReport {
    const order = (arm: string, profit: number) => ({
        arm_id: arm,
        outcome: "delivered" as const,
        profit_if_delivered: profit,
        loss_if_refused: 5000,
        created_at: new Date().toISOString(),
    });
    return {
        test: {
            id: "t1",
            name: "Envoy price",
            product_id: "envoy",
            status: "running",
            started_at: new Date(Date.now() - daysAgo * 86_400_000).toISOString(),
            stopped_at: null,
            courier_fee_iqd: 5000,
        },
        odds: { ship: 0.75, deliver: 0.96 },
        arms: [
            { id: "a", price: 34750, visitors: 3000 },
            { id: "b", price: 29750, visitors: 3000 },
        ],
        orders: [
            ...Array.from({ length: aOrders }, () => order("a", 17298)),
            ...Array.from({ length: bOrders }, () => order("b", 12298)),
        ],
    };
}

afterEach(cleanup);

describe("PriceTestPage", () => {
    it("names the winner when one price clearly earns more per visitor", () => {
        state.report = report(7, 120, 125);
        const { getByTestId } = render(<PriceTestPage />);
        expect(getByTestId("price-test-verdict").dataset.verdict).toBe("winner");
        expect(getByTestId("price-test-arm-a").textContent).toContain("priceTest.winnerPill");
    });

    it("says it is too early in the first days", () => {
        state.report = report(1, 10, 12);
        const { getByTestId } = render(<PriceTestPage />);
        expect(getByTestId("price-test-verdict").dataset.verdict).toBe("too_early");
    });

    it("shows nothing to a member who cannot see profit", () => {
        state.can = false;
        state.report = report(7, 120, 125);
        const { queryByTestId, getByText } = render(<PriceTestPage />);
        expect(queryByTestId("price-test-verdict")).toBeNull();
        expect(getByText("priceTest.noAccess")).toBeTruthy();
        state.can = true;
    });
});
