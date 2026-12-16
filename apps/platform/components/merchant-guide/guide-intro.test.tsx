// @vitest-environment jsdom

import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LanguageProvider, loadEnglish } from "@/components/providers/language-provider";
import { GuideIntro, INTRO_SLIDES } from "./guide-intro";

beforeAll(async () => {
    await loadEnglish();
    localStorage.setItem("schneiders_language", "en");
});
afterEach(cleanup);

function renderIntro() {
    const onContinue = vi.fn();
    render(
        <LanguageProvider>
            <GuideIntro onContinue={onContinue} />
        </LanguageProvider>,
    );
    return { onContinue };
}

const next = (): void => {
    fireEvent.click(screen.getByTestId("merchant-guide-intro-next"));
};

describe("GuideIntro: four moving pictures before the app (Ali, 16 Dec: show, not tell)", () => {
    it("opens on the two days, with the clocks of a middle shop", () => {
        renderIntro();
        expect(screen.getByTestId("merchant-guide-intro-days")).toBeTruthy();
        expect(screen.getByTestId("two-days-old").textContent).toBe("5:25");
        expect(screen.getByTestId("two-days-fermi").textContent).toBe("0:20");
        expect(screen.getByRole("heading").textContent).toBe("5 hours of your day come back");
    });

    it("redraws the day for their own orders", () => {
        renderIntro();
        fireEvent.click(screen.getByTestId("merchant-guide-orders-30_plus"));
        expect(screen.getByTestId("two-days-old").textContent).toBe("10:05");
        expect(screen.getByTestId("two-days-fermi").textContent).toBe("0:40");
        expect(screen.getByRole("heading").textContent).toBe("9 hours of your day come back");
    });

    it("walks the four pictures in order, and back", () => {
        renderIntro();
        for (const slide of INTRO_SLIDES.slice(1)) {
            next();
            expect(screen.getByTestId(`merchant-guide-intro-${slide}`)).toBeTruthy();
        }
        expect(screen.queryByTestId("merchant-guide-intro-next")).toBeNull();
        fireEvent.click(screen.getByTestId("merchant-guide-intro-back"));
        expect(screen.getByTestId("merchant-guide-intro-money")).toBeTruthy();
    });

    it("says one short line a picture: a heading and no paragraph", () => {
        renderIntro();
        for (let i = 0; i < INTRO_SLIDES.length; i++) {
            expect(screen.getAllByRole("heading")).toHaveLength(1);
            expect(document.querySelectorAll("p")).toHaveLength(0);
            if (i < INTRO_SLIDES.length - 1) next();
        }
    });

    it("hands on their answer at the end", () => {
        const { onContinue } = renderIntro();
        fireEvent.click(screen.getByTestId("merchant-guide-orders-1_10"));
        next();
        next();
        next();
        fireEvent.click(screen.getByTestId("merchant-guide-value-continue"));
        expect(onContinue).toHaveBeenCalledWith("1_10");
    });

    it("can be skipped to the end without an answer", () => {
        const { onContinue } = renderIntro();
        fireEvent.click(screen.getByTestId("merchant-guide-intro-skip"));
        fireEvent.click(screen.getByTestId("merchant-guide-value-continue"));
        expect(onContinue).toHaveBeenCalledWith(null);
    });
});
