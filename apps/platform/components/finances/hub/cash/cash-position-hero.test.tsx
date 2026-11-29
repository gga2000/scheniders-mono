import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { LanguageProvider } from "@/components/providers/language-provider";
import { formatIQD } from "@/lib/utils";
import type { CashPositionResult } from "@/hooks/use-cash-position";
import type { PrimeHeld } from "@/lib/finance/cash-on-the-road";
import { CashPositionHero } from "./cash-position-hero";

afterEach(cleanup);

const data: CashPositionResult = {
    cashCollected: 300_000, cashInTransit: 177_000, cashConfirmed: 50_000, cashAtRisk: 80_000,
    netProjection: 400_000, historicalDeliveryRate: 80, inTransitCount: 8, confirmedCount: 2, stuckCount: 3,
    aging: [], oldestStuckDays: 20, stuckOrders: [], byGovernorate: [], cashSeries: [],
};

function view(primeHeld?: PrimeHeld) {
    localStorage.setItem("schneiders_language", "ar");
    return render(
        <LanguageProvider>
            <CashPositionHero data={data} primeHeld={primeHeld} />
        </LanguageProvider>,
    );
}

describe("CashPositionHero", () => {
    it("names the money Prime holds on parcels it delivered, which are off the road", () => {
        const { container } = view({ parcels: 3, collected: 118_000, fee: 15_000 });
        const line = container.querySelector("[data-prime-held]");
        expect(line?.textContent).toContain("عند برايم");
        expect(line?.textContent).toContain(formatIQD(118_000));
        expect(line?.textContent).toContain("3 طرود");
    });

    it("adds no line when Prime holds nothing", () => {
        expect(view({ parcels: 0, collected: 0, fee: 0 }).container.querySelector("[data-prime-held]")).toBeNull();
        cleanup();
        expect(view().container.querySelector("[data-prime-held]")).toBeNull();
    });
});
