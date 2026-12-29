import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { PageReader } from "./read-page";

/** The browser under test lays nothing out: every box and every word says itself where it is. */
const placed = (at?: string | null) => {
    const [left, top, right, bottom] = (at ?? "0 0 0 0").split(" ").map(Number);
    return { left, top, right, bottom, x: left, y: top, width: right - left, height: bottom - top, toJSON: () => at } as DOMRect;
};
const wordsRead = vi.fn();

beforeAll(() => {
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
        return placed(this.getAttribute("data-at"));
    });
    Object.defineProperty(Range.prototype, "getClientRects", {
        configurable: true,
        value(this: Range) {
            wordsRead(this.toString());
            return [placed(this.startContainer.parentElement?.getAttribute("data-words"))];
        },
    });
    vi.stubGlobal("innerHeight", 800);
});
afterAll(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(Range.prototype, "getClientRects");
});
let reader: PageReader | undefined;
afterEach(() => {
    reader?.end();
    wordsRead.mockClear();
    document.body.innerHTML = "";
});

const PAINT = "background-color: rgb(255, 255, 255)";
const CARD = (id: string, top: number, inside = "") => `
    <div data-order-row="${id}" data-at="120 ${top} 880 ${top + 150}">
        <div class="orders-card-surface" data-at="120 ${top} 880 ${top + 150}" style="${PAINT}">
            <span class="w-px" data-at="300 ${top + 10} 301 ${top + 140}" style="${PAINT}"></span>
            <span class="w-px" data-at="500 ${top + 10} 501 ${top + 40}" style="${PAINT}"></span>
            <p data-at="130 ${top + 20} 280 ${top + 40}" data-words="130 ${top + 20} 200 ${top + 40}">زبون</p>
            ${inside}
        </div>
    </div>`;

/** The Orders page at x 100, y 0. */
function reads(inside: string, over = ""): PageReader {
    document.body.innerHTML = `
        <style>* { background-color: transparent; background-image: none; border-top-width: 0px; border-top-color: transparent }</style>
        <header class="app-header" data-at="100 0 1000 60"><button data-at="900 10 940 50"></button></header>
        <main data-at="100 0 1000 2000">${inside}</main>
        ${over}`;
    const root = document.querySelector("main")!;
    Object.defineProperty(root, "clientWidth", { value: 900 });
    return (reader = new PageReader(root, () => {}));
}
const at = ({ left, top, right, bottom }: { left: number; top: number; right: number; bottom: number }) => [left, top, right, bottom];

describe("the Orders page as he reads it", () => {
    it("gives him the cards, the boxes of the toolbar and the search panel to stand on", () => {
        const { ledges } = reads(`
            <div class="orders-toolbar-group" data-at="120 100 400 160"></div>
            <div class="orders-search-panel" data-at="120 200 880 380"></div>
            ${CARD("one", 400)}
            <div data-order-row="two" data-order-grid="two three" data-at="120 563 880 713">
                <div class="orders-card-surface" data-at="120 563 490 713"></div>
                <div class="orders-card-surface" data-at="510 563 880 713"></div>
            </div>`).read();
        expect(ledges.map(({ kind, id }) => (kind === "card" ? id : kind))).toEqual(["bar", "panel", "one", "two", "three"]);
        // Counted from the corner of the page, whatever is beside it. He slides down a long line, not a short one.
        expect(ledges[2]).toMatchObject({ left: 20, top: 400, right: 780, bottom: 550, poles: [200.5] });
    });

    it("keeps him off words, buttons, pictures and badges, and off nothing bigger or his own", () => {
        const { things } = reads(CARD("one", 400, `
            <div style="${PAINT}" data-at="400 420 860 540"><img data-at="410 430 450 470" alt=""></div>
            <span style="${PAINT}" data-at="600 430 640 450" data-words="605 432 635 448">جديد</span>
            <canvas data-bimo data-at="200 350 260 410"></canvas>`)).read();
        // The top bar's button, the name, the picture, and the badge as one with its word.
        expect(things.map(at)).toEqual([[800, 10, 840, 50], [30, 420, 100, 440], [310, 430, 350, 470], [500, 430, 540, 450]]);
    });

    it("does not let him stand on the round ends of a pill", () => {
        const { ledges } = reads(`<button data-bimo-ledge style="border-top-left-radius: 28px" data-at="500 100 900 156"></button>`).read();
        expect(ledges).toHaveLength(1);
        expect(at(ledges[0])).toEqual([412, 100, 788, 156]);
    });

    it("shows him between the buttons of the top bar while it is clear, and under it when it is glass", () => {
        const page = reads(CARD("one", 400));
        const clear = page.read();
        expect(clear.view).toEqual({ left: 0, top: 0, right: 900, bottom: 800 });
        expect(clear.things.map(at)).toContainEqual([800, 10, 840, 50]);
        document.querySelector<HTMLElement>(".app-header")!.style.cssText = PAINT;
        const glass = page.read();
        expect(glass.view.top).toBe(60);
        expect(glass.things.map(at)).not.toContainEqual([800, 10, 840, 50]);
    });

    it("sees what floats over the page now, and that it is gone later", () => {
        const page = reads(CARD("one", 400), `
            <div class="fixed" style="z-index: 40" data-at="0 740 1000 800"><div style="${PAINT}" data-at="300 740 700 790"></div></div>
            <div class="fixed" style="z-index: -10; ${PAINT}" data-at="0 0 1000 800"></div>`);
        const bar = [200, 740, 600, 790];
        const things = page.read().things.map(at);
        expect(things).toContainEqual(bar);
        expect(things).not.toContainEqual([-100, 0, 900, 800]);
        document.querySelector(".fixed")!.remove();
        expect(page.read().things.map(at)).not.toContainEqual(bar);
    });

    it("reads an order again only when something in it changes", async () => {
        const page = reads(CARD("one", 400) + CARD("two", 563));
        page.read();
        expect(wordsRead).toHaveBeenCalledTimes(2);
        page.read();
        expect(wordsRead).toHaveBeenCalledTimes(2);
        document.querySelector("[data-order-row=two] p")!.textContent = "زبون ثاني";
        await Promise.resolve();
        expect(page.changed).toBe(true);
        page.read();
        expect(wordsRead.mock.calls.map(([words]) => words)).toEqual(["زبون", "زبون", "زبون ثاني"]);
    });

    it("still finds every box by the name it has on the page", () => {
        const files = ["orders", "layout", "goals"].flatMap((name) => {
            const dir = join(__dirname, "../..", name);
            return readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((file) => /(?<!\.test)\.tsx$/.test(file)).map((file) => readFileSync(join(dir, file), "utf8"));
        });
        const names = ["orders-toolbar-group", "orders-toolbar-pill", "orders-collapsed-toolbar", "orders-search-panel", "orders-card-surface", "data-order-row=", "data-order-grid=", "data-rows-shifting=", "data-bimo-ledge=", "app-header"];
        expect(names.filter((name) => !files.some((file) => file.includes(name)))).toEqual([]);
    });
});
