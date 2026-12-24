// @vitest-environment jsdom

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LanguageProvider, loadEnglish } from "@/components/providers/language-provider";
import { GuideWelcome } from "./guide-welcome";
import type { GuideAnswers } from "@/lib/merchant-guide/progress";

beforeAll(async () => {
    await loadEnglish();
    localStorage.setItem("schneiders_language", "en");
});
beforeEach(() => {
    // jsdom has no matchMedia, and the caption's voice reads it 300 ms after each
    // line (use-guide-voice). Reduced motion lights the caption at once.
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("prefers-reduced-motion"), media: query }) as MediaQueryList);
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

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
        expect(title()).toBe("Welcome to Fermi");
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

describe("GuideWelcome: the steps, left to right with one total", () => {
    it("numbers each phase in a circle, the rest of the guide too, and adds them up", () => {
        renderWelcome("Noor");
        const steps = screen.getByTestId("merchant-guide-welcome-path");
        const stops = Array.from(steps.querySelectorAll("li[data-testid^='merchant-guide-path-']")).map((li) => li.getAttribute("data-testid"));
        expect(stops).toEqual(["merchant-guide-path-basics", "merchant-guide-path-first_order", "merchant-guide-path-more"]);
        expect(screen.getByTestId("merchant-guide-path-total").textContent).toContain("9");
        const more = screen.getByTestId("merchant-guide-path-more").textContent ?? "";
        expect(more).toContain("3");
        expect(more).toContain("6 more steps");
        expect(more).toContain("whenever you like");
    });

    it("hangs the three basics under the first circle, in order", () => {
        renderWelcome("Noor");
        const basics = screen.getByTestId("merchant-guide-path-basics-steps");
        expect(Array.from(basics.querySelectorAll("li"), (li) => li.textContent)).toEqual(["Shop name and logo", "First product", "Open the shop"]);
    });

    it("says steps, never road or path", () => {
        renderWelcome("Noor");
        const text = screen.getByTestId("merchant-guide-welcome").textContent ?? "";
        expect(text).not.toMatch(/road|path/i);
    });

    it("grows the road and its total when an answer adds a phase", () => {
        renderWelcome("Noor");
        fireEvent.click(screen.getByTestId("merchant-guide-tile-online_and_shop"));
        expect(screen.getByTestId("merchant-guide-path-till").textContent).toContain("3");
        expect(screen.getByTestId("merchant-guide-path-more").textContent).toContain("4");
        expect(screen.getByTestId("merchant-guide-path-total").textContent).toContain("11");
    });
});
