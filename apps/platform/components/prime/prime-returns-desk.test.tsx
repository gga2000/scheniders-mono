// The Returns tab's new look: the map and the list pick the same governorate,
// a product that comes back a lot is marked, and the earlier page stays a tap away.

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { translations } from "@/lib/i18n";
import type { PrimeReturnsSummary } from "@/lib/prime/returns";

const t = (key: string, vars?: Record<string, string | number>) => (translations.en[key] ?? key).replace(/\{(\w+)\}/g, (_, k: string) => String(vars?.[k] ?? `{${k}}`));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t, language: "en" }), useTextDir: () => "ltr" }));

const SUMMARY: PrimeReturnsSummary = {
    finished: 100, returned: 10, rate: 10, previousRate: 14.5, hoursToDeliver: 20, previousHoursToDeliver: 25, savedByResend: 3,
    reasons: [{ reason: "Refused", parcels: 8 }, { reason: null, parcels: 2 }],
    areas: [
        { governorate: "BGD", parcels: 80, returned: 4, rate: 5, days: 0.6, reasons: [{ reason: "Refused", parcels: 4 }] },
        { governorate: "BAS", parcels: 18, returned: 5, rate: 27.8, days: 0.8, reasons: [{ reason: "No answer", parcels: 5 }] },
        { governorate: "DOH", parcels: 2, returned: 1, rate: 50, days: null, reasons: [] },
    ],
};
vi.mock("@/hooks/use-prime-returns", () => ({
    usePrimeReturns: () => ({ summary: SUMMARY, isPending: false, isError: false }),
    usePrimeProductReturns: () => ({ isPending: false, isError: false, products: [{ productId: "p", name: "Musk", imageUrl: null, finished: 40, returned: 12, rate: 30, topReason: null, high: true }] }),
    usePrimeMonthRates: () => ({ isPending: false, isError: false, months: [{ month: "2026-11", delivered: 0, returned: 0, deliveredRate: null }, { month: "2026-12", delivered: 90, returned: 10, deliveredRate: 90 }] }),
}));
vi.mock("@/hooks/use-prime-repeat-returners", () => ({ usePrimeRepeatReturners: () => ({ returners: [] }) }));

import { PrimeReturnsView } from "./prime-returns-view";

const on = (selector: string) => document.querySelector(selector) as HTMLElement;

describe("PrimeReturnsView", () => {
    afterEach(() => {
        cleanup();
        localStorage.clear();
    });

    it("colours each governorate by its rate, and leaves one with few parcels uncoloured", () => {
        render(<PrimeReturnsView />);
        expect(["BGD", "BAS", "DOH", "ANB"].map((code) => on(`[data-map-area=${code}]`).getAttribute("data-tone"))).toEqual(["good", "bad", "little", "little"]);
        expect(screen.getByText("4.5 points better than the 30 days before")).toBeTruthy();
    });

    it("opens a governorate's reasons in the list when it is tapped on the map", () => {
        render(<PrimeReturnsView />);
        fireEvent.click(on("[data-map-area=BAS]"));
        const row = within(on("[data-prime-area=BAS]"));
        expect(row.getByText("No answer")).toBeTruthy();
        expect(row.getByText(/5 of 18 came back/)).toBeTruthy();
        fireEvent.click(on("[data-map-area=BAS]"));
        expect(row.queryByText("No answer")).toBeNull();
    });

    it("marks a product that comes back a lot and keeps an empty month empty", () => {
        render(<PrimeReturnsView />);
        expect(on("[data-prime-product=p]").textContent).toContain("Comes back a lot");
        expect(on('[data-month="2026-11"]').textContent).toContain("—");
        expect(on('[data-month="2026-12"]').textContent).toContain("90%");
    });

    it("goes back to the earlier page and remembers it on this device", () => {
        const { unmount } = render(<PrimeReturnsView />);
        fireEvent.click(screen.getByRole("button", { name: "Back to the earlier look" }));
        expect(on("[data-prime-scorecard]")).toBeTruthy();
        unmount();
        render(<PrimeReturnsView />);
        expect(on("[data-prime-returns-desk]")).toBeNull();
    });
});
