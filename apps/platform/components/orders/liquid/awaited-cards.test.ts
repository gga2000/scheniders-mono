// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { awaitCard, listHasChanged } from "./awaited-cards";

const shown = vi.fn();
let onTop: Element | null = null;

beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("CSS", { escape: (id: string) => id });
    shown.mockClear();
    document.body.innerHTML = `<header></header><main></main>`;
    Object.assign(document, { elementFromPoint: () => onTop });
    Object.assign(HTMLElement.prototype, { animate: vi.fn(() => ({ cancel: shown })) });
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(document, "elementFromPoint");
    Reflect.deleteProperty(HTMLElement.prototype, "animate");
});

function drawCard(id: string, top: number): HTMLElement {
    const row = document.createElement("div");
    row.dataset.orderRow = id;
    row.getBoundingClientRect = () => new DOMRect(100, top, 800, 150);
    document.querySelector("main")?.append(row);
    onTop = row;
    return row;
}

describe("the card of a new order", () => {
    it("is held empty from the moment the list draws it until its drop opens", async () => {
        const coming = awaitCard("a", 900);
        const row = drawCard("a", 200);
        listHasChanged();
        const card = await coming;
        expect(card?.element).toBe(row);
        expect(row.animate).toHaveBeenCalledWith({ opacity: [0, 0] }, { duration: 5000 });
        card?.show();
        expect(shown).toHaveBeenCalledTimes(1);
    });

    it("does not blink away when it could be seen already", async () => {
        const row = drawCard("a", 200);
        const card = await awaitCard("a", 900);
        listHasChanged();
        expect(card?.element).toBe(row);
        expect(row.animate).not.toHaveBeenCalled();
    });

    it("is not waited for forever, nor hidden after that", async () => {
        const coming = awaitCard("a", 900);
        vi.advanceTimersByTime(901);
        expect(await coming).toBeNull();
        const row = drawCard("a", 200);
        listHasChanged();
        expect(row.animate).not.toHaveBeenCalled();
    });

    it("is not taken when only part of it is on the screen, or something lies over it", async () => {
        const coming = awaitCard("a", 900);
        const row = drawCard("a", innerHeight - 40);
        listHasChanged();
        row.getBoundingClientRect = () => new DOMRect(100, 20, 800, 150);
        onTop = document.querySelector("header");
        listHasChanged();
        vi.advanceTimersByTime(901);
        expect(await coming).toBeNull();
        expect(row.animate).not.toHaveBeenCalled();
    });
});
