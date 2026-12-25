// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import type { WowMetric } from "@/lib/analytics/dashboard-calculations";

const money = vi.hoisted(() => ({ revealed: false }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key, language: "ar" }) }));
vi.mock("@/components/providers/financial-visibility-provider", () => ({ useFinancialVisibility: () => ({ revealed: money.revealed, canReveal: true }) }));

import { WeekOverWeek } from "./week-over-week";

afterEach(cleanup);

/** The first week with sales: nothing before it, so there is no percentage and the change is the sum itself. */
const firstSales: WowMetric = { label: "Revenue", current: 75_000, previous: 0, delta: 75_000, deltaPct: null, isFinancial: true };

describe("WeekOverWeek", () => {
    it("never prints the sum in the change chip while money is hidden", () => {
        money.revealed = false;
        render(<WeekOverWeek metrics={[firstSales]} />);
        expect(document.body.textContent).not.toMatch(/75/);
    });

    it("shows the change once money is shown", () => {
        money.revealed = true;
        render(<WeekOverWeek metrics={[firstSales]} />);
        expect(document.body.textContent).toContain("+75,000");
    });

    it("keeps a percentage, which gives no sum away", () => {
        money.revealed = false;
        render(<WeekOverWeek metrics={[{ ...firstSales, previous: 60_000, delta: 15_000, deltaPct: 25 }]} />);
        expect(document.body.textContent).toContain("+25%");
    });
});
