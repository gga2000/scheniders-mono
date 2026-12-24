/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { pageWindowOpen, usePageWindowOpen } from "./use-page-window";

afterEach(() => {
    cleanup();
    document.body.innerHTML = "";
});

function addWindow(attrs: Record<string, string>, inner = ""): HTMLElement {
    const win = document.createElement("div");
    for (const [name, value] of Object.entries(attrs)) win.setAttribute(name, value);
    win.innerHTML = inner;
    document.body.appendChild(win);
    return win;
}

describe("pageWindowOpen", () => {
    it("is false with no window open", () => {
        expect(pageWindowOpen(null)).toBe(false);
    });

    it("is true while a Radix dialog, alert or hand-made modal is open", () => {
        const dialog = addWindow({ role: "dialog", "data-state": "open" });
        expect(pageWindowOpen(null)).toBe(true);
        dialog.remove();
        const alert = addWindow({ role: "alertdialog", "data-state": "open" });
        expect(pageWindowOpen(null)).toBe(true);
        alert.remove();
        addWindow({ role: "dialog", "aria-modal": "true" });
        expect(pageWindowOpen(null)).toBe(true);
    });

    it("is false for a window that is closing or closed", () => {
        addWindow({ role: "dialog", "data-state": "closed" });
        expect(pageWindowOpen(null)).toBe(false);
    });

    it("never counts the guide's own card, notes or list", () => {
        addWindow({ role: "dialog", "aria-modal": "true", class: "merchant-guide-card" });
        expect(pageWindowOpen(null)).toBe(false);
    });

    it("keeps the card when the window holds what the guide points at", () => {
        addWindow({ role: "dialog", "data-state": "open" }, '<button data-guide="inside">x</button>');
        expect(pageWindowOpen('[data-guide="inside"]')).toBe(false);
        expect(pageWindowOpen('[data-guide="elsewhere"]')).toBe(true);
    });
});

function Probe({ target }: { target: string | null }) {
    return <span data-testid="aside">{String(usePageWindowOpen(target))}</span>;
}

describe("usePageWindowOpen", () => {
    it("turns true when a window opens and false when it closes", async () => {
        render(<Probe target={null} />);
        expect(screen.getByTestId("aside").textContent).toBe("false");

        const win = addWindow({ role: "dialog", "data-state": "open" });
        await waitFor(() => expect(screen.getByTestId("aside").textContent).toBe("true"));

        win.setAttribute("data-state", "closed");
        await waitFor(() => expect(screen.getByTestId("aside").textContent).toBe("false"));
    });

    it("looks through the page once for many changes, however many parts of the guide watch", async () => {
        render(<><Probe target={null} /><Probe target={null} /><Probe target={null} /></>);
        const look = vi.spyOn(document, "querySelectorAll");
        for (let i = 0; i < 20; i++) {
            document.body.appendChild(document.createElement("p"));
            await Promise.resolve();
        }
        await new Promise((resolve) => requestAnimationFrame(resolve));
        expect(look).toHaveBeenCalledTimes(1);
        look.mockRestore();
    });
});
