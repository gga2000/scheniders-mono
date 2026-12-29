// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OpenParcel } from "@/hooks/use-packing-station";
import type { PackLine } from "@/lib/packing/pack-scan";
import type { Order } from "@/types/order";
import { throwPath } from "./box-motion";
import { PackingBox } from "./packing-box";

let still = false;
let running: FakeAnimation[] = [];
/** Runs until the test says it has ended, like a browser's own. */
class FakeAnimation {
    finish: () => void = () => undefined;
    cancel: () => void = () => undefined;
    updatePlaybackRate = vi.fn();
    readonly finished: Promise<void>;
    constructor(readonly element: Element, readonly options: KeyframeAnimationOptions) {
        this.finished = new Promise((resolve, reject) => {
            this.finish = resolve;
            this.cancel = () => reject(new DOMException("cut short", "AbortError"));
        });
        this.finished.catch(() => undefined);
        running.push(this);
    }
}
/** Ends everything that moves, and lets the page answer. */
const settle = () =>
    act(async () => {
        running.splice(0).forEach((animation) => animation.finish());
        await new Promise((resolve) => setTimeout(resolve));
    });

const line = (key: string, over: Partial<PackLine> = {}): PackLine => ({
    key, name: key, variantName: null, imageUrl: null, quantity: 1, openBox: false, giftWrap: false,
    barcode: null, productId: key, variantId: null, serials: false, sticker: false, ...over,
});
const parcel = (id: string, lines: PackLine[], confirmed: string[] = [], serials: [string, string[]][] = []): OpenParcel => ({
    order: { id, order_id: `42612250${id}` } as Order,
    lines, confirmed: new Set(confirmed), tapped: new Set(), wrongScans: 0, serials: new Map(serials), serialAsk: null,
});

/** The parts of the station the box works with: the open parcel's photos and the list of what was packed. */
function Station({ open, packed = null }: { open: OpenParcel | null; packed?: string | null }) {
    return (
        <>
            <main>{open?.lines.map((l) => <button key={l.key} data-pack-line={l.key} />)}</main>
            <ul>{packed && <li data-pack-row={packed}><span data-testid="tick" /></li>}</ul>
            <PackingBox parcel={open} packedId={packed} />
        </>
    );
}
/** The boxes from back to front of the page: one on its way to the list comes first, the one being packed last. */
const boxes = () => [...document.querySelectorAll("[data-parcel]")].map((one) => one.getAttribute("data-parcel"));
const box = () => [...document.querySelectorAll("[data-parcel]")].at(-1)!;
const tick = () => document.querySelector("[data-testid=tick]");
const pieces = () => [...document.querySelectorAll("[data-piece]")];
const thrown = () => running.filter((animation) => animation.element.hasAttribute("data-piece"));

beforeEach(() => {
    still = false;
    running = [];
    vi.stubGlobal("matchMedia", () => ({ matches: still, addEventListener: () => undefined, removeEventListener: () => undefined }));
    vi.stubGlobal("CSS", { escape: (id: string) => id });
    Element.prototype.animate = function (_frames, options) {
        return new FakeAnimation(this, options as KeyframeAnimationOptions) as unknown as Animation;
    };
    Element.prototype.getAnimations = function () {
        return running.filter((animation) => this.contains(animation.element)) as unknown as Animation[];
    };
});
afterEach(() => {
    cleanup();
    Reflect.deleteProperty(Element.prototype, "animate");
    Reflect.deleteProperty(Element.prototype, "getAnimations");
    vi.unstubAllGlobals();
});

const lines = [line("a", { imageUrl: "/a.webp" }), line("b", { quantity: 5 })];

describe("the packing station's box", () => {
    it("stands open and empty before the first label, as a picture only", () => {
        render(<Station open={null} />);
        expect(box().getAttribute("data-parcel")).toBe("open");
        expect(box().getAttribute("aria-hidden")).toBe("true");
        expect(pieces()).toHaveLength(0);
        expect(running).toHaveLength(0);
    });

    it("takes the photo of each confirmed line, and no more than three of one", () => {
        const { rerender } = render(<Station open={parcel("01", lines)} />);
        rerender(<Station open={parcel("01", lines, ["a"])} />);
        expect(pieces()).toHaveLength(1);
        expect(pieces()[0].querySelector("img")?.src).toContain("a.webp");
        expect(thrown()).toHaveLength(1);
        rerender(<Station open={parcel("01", lines, ["a", "b"])} />);
        expect(pieces()).toHaveLength(4);
        // Only what is new is thrown, one after the other.
        expect(thrown().map((animation) => animation.options.delay)).toEqual([0, 0, 110, 220]);
        expect(box().getAttribute("data-parcel")).toBe("open");
    });

    it("takes a tracked product with each number that is read", () => {
        const tracked = [line("phone", { quantity: 2, serials: true })];
        const { rerender } = render(<Station open={parcel("01", tracked, ["phone"])} />);
        expect(pieces()).toHaveLength(0);
        rerender(<Station open={parcel("01", tracked, ["phone"], [["phone", ["SN-1"]]])} />);
        expect(pieces()).toHaveLength(1);
        rerender(<Station open={parcel("01", tracked, ["phone"], [["phone", []]])} />);
        expect(pieces()).toHaveLength(0);
    });

    it("shuts when the parcel is saved and the last piece is in, then goes to its row while the next box takes its place", async () => {
        const { rerender } = render(<Station open={parcel("01", [line("a")])} />);
        rerender(<Station open={parcel("01", [line("a")], ["a"])} />);
        rerender(<Station open={null} packed="01" />);
        expect(boxes()).toEqual(["open"]);
        await settle();
        expect(boxes()).toEqual(["shut"]);
        const shut = box();
        expect(shut.textContent).toBe("4261225001");
        await settle();
        expect(boxes()).toEqual(["shut", "open"]);
        // The same box, not a new drawing of it that would shut all over again.
        expect(document.querySelector("[data-parcel=shut]")).toBe(shut);
        expect(running.map((animation) => animation.element)).toContain(tick());
        await settle();
        expect(boxes()).toEqual(["open"]);
        expect(pieces()).toHaveLength(0);
    });

    it("starts the next box at the next label, wherever the last one is", async () => {
        const { rerender } = render(<Station open={parcel("01", [line("a")])} />);
        rerender(<Station open={parcel("01", [line("a")], ["a"])} />);
        rerender(<Station open={null} packed="01" />);
        await settle();
        expect(boxes()).toEqual(["shut"]);
        rerender(<Station open={parcel("02", lines)} packed="01" />);
        expect(boxes()).toEqual(["open"]);
        expect(pieces()).toHaveLength(0);
        await settle();
        // Still being shut, the old one's way to the list is off.
        expect(running).toHaveLength(0);
    });

    it("lets a box that is on its way arrive when the next label comes", async () => {
        const { rerender } = render(<Station open={parcel("01", [line("a")])} />);
        rerender(<Station open={parcel("01", [line("a")], ["a"])} />);
        rerender(<Station open={null} packed="01" />);
        await settle();
        await settle();
        rerender(<Station open={parcel("02", lines, ["a"])} packed="01" />);
        expect(boxes()).toEqual(["shut", "open"]);
        expect(box().querySelectorAll("[data-piece]")).toHaveLength(1);
        await settle();
        expect(boxes()).toEqual(["open"]);
    });

    it("fades a box away that has no row to go to, because its parcel was undone meanwhile", async () => {
        const { rerender } = render(<Station open={parcel("01", [line("a")])} />);
        rerender(<Station open={parcel("01", [line("a")], ["a"])} />);
        rerender(<Station open={null} packed="01" />);
        await settle();
        tick()?.parentElement?.remove();
        await settle();
        expect(boxes()).toEqual(["shut", "open"]);
        await settle();
        expect(boxes()).toEqual(["open"]);
    });

    it("is empty again when the parcel is left or set aside", async () => {
        const { rerender } = render(<Station open={parcel("01", lines, [])} />);
        rerender(<Station open={parcel("01", lines, ["a"])} />);
        rerender(<Station open={null} />);
        expect(pieces()).toHaveLength(0);
        await settle();
        expect(box().getAttribute("data-parcel")).toBe("open");
    });

    it("does not throw in again what was in it when the station opens", () => {
        render(<Station open={parcel("01", lines, ["a"])} />);
        expect(pieces()).toHaveLength(1);
        expect(thrown()).toHaveLength(0);
    });

    it("with motion off it is simply open, then shut until the next label", async () => {
        still = true;
        const { rerender } = render(<Station open={parcel("01", [line("a")])} />);
        rerender(<Station open={parcel("01", [line("a")], ["a"])} />);
        expect(pieces()).toHaveLength(1);
        rerender(<Station open={null} packed="01" />);
        await settle();
        expect(box().getAttribute("data-parcel")).toBe("shut");
        await settle();
        expect(box().getAttribute("data-parcel")).toBe("shut");
        rerender(<Station open={parcel("02", lines)} />);
        expect(box().getAttribute("data-parcel")).toBe("open");
        expect(running).toHaveLength(0);
    });
});

describe("throwPath", () => {
    /** Where a point inside the turned box is seen on the page, from the box's middle. */
    const seen = (transform: string) => {
        const [x, y, z] = transform.match(/translate3d\(([^)]+)\)/)![1].split(",").map(Number.parseFloat);
        const [across, down] = [(-32 * Math.PI) / 180, (-27 * Math.PI) / 180];
        const turned = { x: x * Math.cos(across) + z * Math.sin(across), z: z * Math.cos(across) - x * Math.sin(across) };
        const flat = { y: y * Math.cos(down) - turned.z * Math.sin(down), z: y * Math.sin(down) + turned.z * Math.cos(down) };
        const near = 900 / (900 - flat.z);
        return { x: turned.x * near, y: (flat.y + 59.4) * near - 59.4, scale: Number(transform.match(/ scale\(([\d.]+)\)/)![1]) * near };
    };

    it.each([0, 1, 2])("leaves exactly where the photo lies (piece %i of its line)", (copy) => {
        const [first] = throwPath({ dx: -620, dy: -310, scale: 1.08 }, { n: copy, copy, lineKey: "a", imageUrl: null });
        const start = seen(String(first.transform));
        expect(start.x).toBeCloseTo(-620, 0);
        expect(start.y).toBeCloseTo(-310, 0);
        expect(start.scale).toBeCloseTo(1.08, 2);
    });
});
