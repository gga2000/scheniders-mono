// @vitest-environment jsdom

import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LanguageProvider, loadEnglish } from "@/components/providers/language-provider";
import { GuideWelcome } from "./guide-welcome";
import type { GuideAnswers } from "./use-merchant-guide-data";

beforeAll(async () => {
    await loadEnglish();
    localStorage.setItem("schneiders_language", "en");
});
afterEach(cleanup);

function renderWelcome(initialName: string, initial?: GuideAnswers) {
    const onStart = vi.fn();
    render(
        <LanguageProvider>
            <GuideWelcome
                locale="en"
                soundOn={false}
                onToggleSound={() => {}}
                onStart={onStart}
                saving={false}
                initialName={initialName}
                initial={initial}
            />
        </LanguageProvider>,
    );
    return { onStart };
}

const title = (): string => screen.getByTestId("merchant-guide-welcome-title").textContent ?? "";
const nameField = (): HTMLInputElement => screen.getByTestId("merchant-guide-owner-name") as HTMLInputElement;
const start = (): HTMLButtonElement => screen.getByTestId("merchant-guide-start") as HTMLButtonElement;

describe("GuideWelcome: the owner's own name (Ali, 29 Nov: not the shop's)", () => {
    it("asks for it, greets by it as it is typed, and starts only once it is there", () => {
        const { onStart } = renderWelcome("");
        expect(nameField().value).toBe("");
        expect(title()).toBe("Welcome to Scheniders");
        fireEvent.click(screen.getByTestId("merchant-guide-tile-online"));
        fireEvent.click(screen.getByTestId("merchant-guide-tile-solo"));
        expect(start().disabled).toBe(true);

        fireEvent.change(nameField(), { target: { value: "  Ali   Hassan " } });
        expect(title()).toBe("Hi Ali");
        expect(start().disabled).toBe(false);
        fireEvent.click(start());
        expect(onStart).toHaveBeenCalledWith({ channel: "online", staff: false }, "Ali Hassan");
    });

    it("fills in a name the app already has", () => {
        renderWelcome("Noor");
        expect(nameField().value).toBe("Noor");
        expect(title()).toBe("Hi Noor");
    });

    it("comes back from the first step with the answers kept", () => {
        const { onStart } = renderWelcome("Noor", { channel: "online_and_shop", staff: true });
        expect(screen.getByTestId("merchant-guide-tile-online_and_shop").getAttribute("aria-checked")).toBe("true");
        fireEvent.click(start());
        expect(onStart).toHaveBeenCalledWith({ channel: "online_and_shop", staff: true }, "Noor");
    });
});

describe("GuideWelcome: the road, left to right with one total", () => {
    it("numbers each phase in a circle and adds up the whole road", () => {
        renderWelcome("Noor");
        const road = screen.getByTestId("merchant-guide-welcome-path");
        const stops = Array.from(road.querySelectorAll("li[data-testid^='merchant-guide-path-']")).map((li) => li.getAttribute("data-testid"));
        expect(stops).toEqual(["merchant-guide-path-basics", "merchant-guide-path-first_order", "merchant-guide-path-more"]);
        expect(screen.getByTestId("merchant-guide-path-total").textContent).toContain("9");
    });

    it("grows the road and its total when an answer adds a phase", () => {
        renderWelcome("Noor");
        fireEvent.click(screen.getByTestId("merchant-guide-tile-online_and_shop"));
        expect(screen.getByTestId("merchant-guide-path-till").textContent).toContain("3");
        expect(screen.getByTestId("merchant-guide-path-total").textContent).toContain("11");
    });
});
