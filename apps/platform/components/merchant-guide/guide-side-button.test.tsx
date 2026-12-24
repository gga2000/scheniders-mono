// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LanguageProvider } from "@/components/providers/language-provider";
import { GuideList } from "./guide-list";
import { GuidePill } from "./guide-pill";
import { useGuideSetup } from "./guide-setup-store";

const ITEMS = [{ id: "a", labelKey: "guide.name", minutes: 2, done: true }, { id: "b", labelKey: "guide.name", minutes: 3, done: false }];
const slot = document.createElement("div");
document.body.append(slot);

afterEach(() => {
    cleanup();
    act(() => useGuideSetup.setState({ sideSlot: null, sideFolded: false }));
});

describe("the guide's button", () => {
    it("sits in the side bar where there is one, with its count, and floats nowhere", () => {
        useGuideSetup.setState({ sideSlot: slot, sideFolded: true });
        const onOpen = vi.fn();
        const { container } = render(<LanguageProvider><GuidePill left={0} label="دليلك" done={3} total={8} onOpen={onOpen} /></LanguageProvider>);
        expect(container.innerHTML).toBe("");
        expect(slot.textContent).toBe("3/8");
        fireEvent.click(screen.getByTestId("merchant-guide-pill"));
        expect(onOpen).toHaveBeenCalledOnce();
    });

    it("floats where there is no side bar", () => {
        const { container } = render(<LanguageProvider><GuidePill left={0} label="دليلك" done={3} total={8} /></LanguageProvider>);
        expect(container.querySelector('[data-testid="merchant-guide-pill"]')?.className).toContain("fixed");
    });

    it("opens and closes the list from the side bar, and a press outside closes it", () => {
        useGuideSetup.setState({ sideSlot: slot });
        render(<LanguageProvider><GuideList items={ITEMS} left={0} onPick={() => {}} onHide={() => {}} /></LanguageProvider>);
        const press = () => {
            const button = screen.getByTestId("merchant-guide-list");
            fireEvent.mouseDown(button);
            fireEvent.click(button);
        };
        press();
        expect(screen.getByRole("dialog")).toBeTruthy();
        press();
        expect(screen.queryByRole("dialog")).toBeNull();
        press();
        fireEvent.mouseDown(document.body);
        expect(screen.queryByRole("dialog")).toBeNull();
    });
});
