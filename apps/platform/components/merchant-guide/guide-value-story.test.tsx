// @vitest-environment jsdom

import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LanguageProvider, loadEnglish } from "@/components/providers/language-provider";
import { GuideValueStory } from "./guide-value-story";

beforeAll(async () => {
    await loadEnglish();
    localStorage.setItem("schneiders_language", "en");
});
afterEach(cleanup);

function renderStory() {
    const onContinue = vi.fn();
    render(
        <LanguageProvider>
            <GuideValueStory onContinue={onContinue} />
        </LanguageProvider>,
    );
    return { onContinue };
}

const win = (): string => screen.getByTestId("merchant-guide-value-win").textContent ?? "";
const go = (): HTMLButtonElement => screen.getByTestId("merchant-guide-value-continue") as HTMLButtonElement;

describe("GuideValueStory: the two days, in the merchant's own orders (Ali, 16 Dec)", () => {
    it("waits for the orders answer before it lets them on", () => {
        const { onContinue } = renderStory();
        expect(go().disabled).toBe(true);
        fireEvent.click(go());
        expect(onContinue).not.toHaveBeenCalled();
    });

    it("counts the old way at 14 minutes an order and recounts the day for each answer", () => {
        renderStory();
        expect(screen.getByTestId("merchant-guide-value-old-minutes").textContent).toBe("14 minutes");
        fireEvent.click(screen.getByTestId("merchant-guide-orders-10_30"));
        expect(win()).toContain("With 20 orders a day:");
        expect(win()).toContain("more than 5 hours");
        expect(win()).toContain("150 hours a month.");
        fireEvent.click(screen.getByTestId("merchant-guide-orders-starting"));
        expect(win()).toContain("With 5 orders a day:");
        expect(win()).toContain("more than an hour");
    });

    it("hands the answer on", () => {
        const { onContinue } = renderStory();
        fireEvent.click(screen.getByTestId("merchant-guide-orders-30_plus"));
        fireEvent.click(go());
        expect(onContinue).toHaveBeenCalledWith("30_plus");
    });
});
