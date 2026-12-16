// @vitest-environment jsdom

import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { LanguageProvider, loadEnglish } from "@/components/providers/language-provider";
import { GuideValueMeter } from "./guide-value-meter";

beforeAll(async () => {
    await loadEnglish();
    localStorage.setItem("schneiders_language", "en");
});
afterEach(cleanup);

const meter = (orders: number, band?: "starting" | "10_30") =>
    render(
        <LanguageProvider>
            <GuideValueMeter orders={orders} band={band} />
        </LanguageProvider>,
    );

describe("GuideValueMeter: what Fermi gave back (Ali, 16 Dec)", () => {
    it("counts 13 minutes for every real order", () => {
        meter(10);
        expect(screen.getByTestId("merchant-guide-meter-time").textContent).toBe("2 hours and 10 minutes");
    });

    it("says one order, one hour and whole hours plainly", () => {
        meter(1);
        expect(screen.getByTestId("merchant-guide-meter-time").textContent).toBe("13 minutes");
        expect(screen.getByTestId("merchant-guide-meter").textContent).toContain("From 1 order");
    });

    it("before the first order shows the day their own answer promised", () => {
        meter(0, "starting");
        expect(screen.queryByTestId("merchant-guide-meter-time")).toBeNull();
        expect(screen.getByTestId("merchant-guide-meter-ahead").textContent).toBe("With 5 orders a day: more than an hour comes back to you every day.");
    });
});
