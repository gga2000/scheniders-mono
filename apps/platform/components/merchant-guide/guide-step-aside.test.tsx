/// <reference types="vitest/globals" />
// @vitest-environment jsdom

// Concept A of the card placement board (29 Nov): the guide's card and notes
// step aside while the page has a window open, and leave room at the bottom
// of the page so its last row scrolls clear of them.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { GuideCoachCard } from "./guide-coach-card";
import { GuideNote } from "./guide-note";
import type { GuideVoice } from "./use-guide-voice";

beforeEach(() => {
    // jsdom has no matchMedia, and the caption's voice reads it 300 ms after each
    // line (use-guide-voice). Reduced motion lights the caption at once.
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("prefers-reduced-motion"), media: query }) as MediaQueryList);
});
afterEach(() => {
    cleanup();
    document.body.innerHTML = "";
    vi.unstubAllGlobals();
});

const VOICE: GuideVoice = { words: ["Hello"], lit: -1, speaking: false, replay: () => {} };

function openWindow(inner = ""): HTMLElement {
    const win = document.createElement("div");
    win.setAttribute("role", "dialog");
    win.setAttribute("data-state", "open");
    win.innerHTML = inner;
    document.body.appendChild(win);
    return win;
}

const isHidden = (testId: string): boolean => screen.getByTestId(testId).classList.contains("hidden");

function renderNote() {
    render(
        <GuideNote
            line="fo.offer"
            title="First order"
            locale="en"
            soundOn={false}
            onToggleSound={() => {}}
            pillLeft={16}
            primary={{ label: "Go", onClick: () => {} }}
        />,
    );
}

function renderCard(target: string | null) {
    const box = target ? { top: 10, left: 10, width: 40, height: 20, of: target } : null;
    render(
        <GuideCoachCard heading="First order · 1 of 6" voice={VOICE} soundOn={false} onToggleSound={() => {}} checkText="" box={box} dockLeft={16} onMinimize={() => {}} />,
    );
}

describe("GuideNote steps aside for a page window", () => {
    it("hides while a window is open and comes back when it closes", async () => {
        renderNote();
        expect(isHidden("merchant-guide-first-order")).toBe(false);
        const win = openWindow();
        await waitFor(() => expect(isHidden("merchant-guide-first-order")).toBe(true));
        win.remove();
        await waitFor(() => expect(isHidden("merchant-guide-first-order")).toBe(false));
    });

    it("keeps room under the page as tall as the note, also while it steps aside", async () => {
        renderNote();
        const room = screen.getByTestId("merchant-guide-first-order-room");
        // jsdom lays nothing out: the note measures 0, so the room is its bottom (24) plus the gap (16).
        expect(room.style.height).toBe("40px");
        openWindow();
        await waitFor(() => expect(isHidden("merchant-guide-first-order")).toBe(true));
        // The page under the window doesn't shift.
        expect(room.style.height).toBe("40px");
    });
});

describe("room under a page that fills the window", () => {
    it("both cards hide their room there, so the editor cannot slide up", () => {
        renderNote();
        renderCard(null);
        for (const id of ["merchant-guide-first-order-room", "merchant-guide-room"]) {
            expect(screen.getByTestId(id).className).toBe("in-data-fills-window:hidden");
        }
    });
});

describe("GuideCoachCard steps aside for a page window", () => {
    it("hides while a window is open that doesn't hold what it points at", async () => {
        document.body.insertAdjacentHTML("beforeend", '<button data-guide="on-page">x</button>');
        renderCard('[data-guide="on-page"]');
        expect(isHidden("merchant-guide-card")).toBe(false);
        // Beside the element it points at, the card needs no room at the bottom.
        expect(screen.getByTestId("merchant-guide-room").style.height).toBe("0px");
        const win = openWindow();
        await waitFor(() => expect(isHidden("merchant-guide-card")).toBe(true));
        win.remove();
        await waitFor(() => expect(isHidden("merchant-guide-card")).toBe(false));
    });

    it("stays when the window holds what it points at", async () => {
        openWindow('<button data-guide="in-window">x</button>');
        renderCard('[data-guide="in-window"]');
        expect(isHidden("merchant-guide-card")).toBe(false);
    });

    it("keeps room under the page only while it rests at the bottom", () => {
        renderCard(null);
        // Docked with nothing to point at: the card's height (0 in jsdom) plus the pill's band.
        expect(screen.getByTestId("merchant-guide-room").style.height).toBe("60px");
    });
});
