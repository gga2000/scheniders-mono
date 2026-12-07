// @vitest-environment jsdom
import { formatIQD } from "@/lib/utils";
import { describe, it, expect, afterEach, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { ProductStatsStrip } from "./product-stats-strip";

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k, language: "en" }) }));
const visibility = vi.hoisted(() => ({ revealed: true }));
vi.mock("@/components/providers/financial-visibility-provider", () => ({
    useFinancialVisibility: () => ({ revealed: visibility.revealed, canReveal: true, toggle: () => {} }),
}));

/**
 * The product editor does not mount the order book (PERF-D1), so its sales
 * figures can be unknown. Unknown must read as "--", not as "0 sold".
 */
function statValue(label: string): string | null {
    return screen.getByText(label).nextElementSibling?.textContent ?? null;
}

afterEach(() => {
    cleanup();
    visibility.revealed = true;
});

describe("ProductStatsStrip", () => {
    it("shows -- for sales it was not given, never 0, and no margin without cost access", () => {
        render(<ProductStatsStrip />);
        expect(statValue("products.ed.perf.totalSales")).toBe("--");
        expect(statValue("products.ed.perf.revenue")).toBe("--");
        expect(statValue("products.ed.perf.avgOrderValue")).toBe("--");
        expect(screen.queryByText("products.ed.perf.profitMargin")).toBeNull();
    });

    it("shows the figures it is given, a real zero included", () => {
        render(<ProductStatsStrip timesSold={0} totalRevenue={25000} averageOrderValue={12500} profitMargin={40} />);
        expect(statValue("products.ed.perf.totalSales")).toBe("0");
        expect(statValue("products.ed.perf.revenue")).toBe(formatIQD(25000));
        expect(statValue("products.ed.perf.avgOrderValue")).toBe(formatIQD(12500));
        expect(statValue("products.ed.perf.profitMargin")).toBe("40.0%");
    });

    it("hides money until the eye is opened, like every other money figure", () => {
        visibility.revealed = false;
        render(<ProductStatsStrip timesSold={3} totalRevenue={25000} />);
        expect(statValue("products.ed.perf.totalSales")).toBe("3");
        expect(statValue("products.ed.perf.revenue")).not.toBe(formatIQD(25000));
    });
});
