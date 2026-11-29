/// <reference types="vitest/globals" />
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { arcPoint, bloomFrames, fadeFrames, FillLight, FillMark, filledFields, hopFrames, hopMs, NO_FILL, type AutoFill } from "./fill-effect";

interface Played {
    element: Element;
    keyframes: Keyframe[];
    options: KeyframeAnimationOptions;
    cancel: ReturnType<typeof vi.fn>;
    finish: () => void;
}

let played: Played[] = [];
let calm = false;
/** When set, every animation finishes at once, so the light runs its whole flight. */
let instant = false;
const rects = new WeakMap<Element, DOMRect>();

function place(element: Element, x: number, y: number, width: number, height: number) {
    rects.set(element, DOMRect.fromRect({ x, y, width, height }));
}

beforeEach(() => {
    played = [];
    calm = false;
    instant = false;
    Object.defineProperty(window, "matchMedia", {
        configurable: true,
        value: (query: string) => ({ matches: calm && query.includes("reduce"), media: query }),
    });
    Element.prototype.animate = function (this: Element, keyframes: Keyframe[] | PropertyIndexedKeyframes | null, options?: number | KeyframeAnimationOptions) {
        const cancel = vi.fn();
        let finish = () => {};
        const finished = new Promise<void>((resolve) => {
            finish = resolve;
        });
        if (instant) finish();
        played.push({ element: this, keyframes: keyframes as Keyframe[], options: options as KeyframeAnimationOptions, cancel, finish });
        return { cancel, finished } as unknown as Animation;
    };
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
        return rects.get(this) ?? DOMRect.fromRect();
    });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ font: "", measureText: () => ({ width: 80 }) } as unknown as CanvasRenderingContext2D);
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

function Form({ fill, chip = true }: { fill: AutoFill; chip?: boolean }) {
    return (
        <div>
            <div data-testid="scroller" className="relative">
                <FillLight fill={fill} />
                {chip && <div data-testid="chip" data-fill-origin="voice" />}
                <div data-testid="name" className="relative isolate">
                    <input defaultValue="حيدر كاظم" style={{ paddingLeft: "12px" }} />
                    <FillMark field="customer_name" />
                </div>
                <div data-testid="phone" className="relative isolate">
                    <input defaultValue="0770 123 4567" style={{ paddingLeft: "12px" }} />
                    <FillMark field="phone" />
                </div>
            </div>
        </div>
    );
}

const FILL: AutoFill = { run: 1, source: "voice", fields: ["customer_name", "phone"] };

/** Lays the form out: a 400px tall scroll area, the chip at its top, the name field at y 100, the phone field at `phoneY`. */
function layOut(phoneY = 160) {
    place(screen.getByTestId("scroller"), 0, 0, 600, 400);
    const chip = screen.queryByTestId("chip");
    if (chip) place(chip, 20, 20, 32, 32);
    for (const [id, y] of [["name", 100], ["phone", phoneY]] as const) {
        const wrapper = screen.getByTestId(id);
        place(wrapper, 0, y, 280, 36);
        place(wrapper.querySelector("input") as HTMLInputElement, 0, y, 280, 36);
    }
}

function fill(fillValue: AutoFill, phoneY?: number, chip = true) {
    const view = render(<Form fill={NO_FILL} chip={chip} />);
    layOut(phoneY);
    view.rerender(<Form fill={fillValue} chip={chip} />);
    return view;
}

const on = (field: string, part: "ring" | "veil") => played.find((p) => p.element.getAttribute(`data-fill-${part}`) === field);
const translate = (frame: Keyframe) => String(frame.transform).match(/translate\(([-\d.]+)px, ([-\d.]+)px\)/)?.slice(1).map(Number);

describe("filledFields", () => {
    it("keeps the fields a fill wrote, in the order the light visits them", () => {
        expect(filledFields({ notes: "قطعتين", phone: "07701234567", customer_name: " ", city: "بغداد" })).toEqual(["phone", "city", "notes"]);
    });
});

describe("the light's flight", () => {
    it("takes longer over longer hops, within bounds", () => {
        expect(hopMs(0)).toBe(170);
        expect(hopMs(200)).toBe(214);
        expect(hopMs(5000)).toBe(320);
    });

    it("arcs upward between two points", () => {
        const a = { x: 0, y: 100 };
        const b = { x: 200, y: 100 };
        expect(arcPoint(a, b, 0)).toEqual(a);
        expect(arcPoint(a, b, 1)).toEqual(b);
        expect(arcPoint(a, b, 0.5).y).toBeLessThan(100);
        expect(arcPoint(b, a, 0.5).y).toBeLessThan(100);
    });

    it("blooms, hops from one point to the next swelling as it lands, and melts away", () => {
        expect(bloomFrames({ x: 36, y: 36 })[0]).toMatchObject({ offset: 0, opacity: 0 });
        const hop = hopFrames({ x: 36, y: 36 }, { x: 92, y: 118 }, false);
        expect(translate(hop[0])).toEqual([36, 36]);
        expect(translate(hop.at(-1) ?? {})).toEqual([92, 118]);
        expect(hop.at(-1)?.transform).toContain("scale(1.22)");
        expect(hopFrames({ x: 92, y: 118 }, { x: 330, y: 118 }, true)[0].transform).toContain("scale(1.22)");
        expect(fadeFrames({ x: 330, y: 118 }).at(-1)).toMatchObject({ offset: 1, opacity: 0 });
    });
});

/** Lets the light's chained hops run. */
const flush = () => act(async () => {
    for (let tick = 0; tick < 50; tick++) await Promise.resolve();
});

const orbFlights = () => played.filter((p) => p.element.classList.contains("fill-light-orb"));
const landingsOf = (flights: Played[]) => flights.map((p) => translate(p.keyframes.at(-1) ?? {}));

describe("FillLight", () => {
    it("stays still before the first fill", () => {
        render(<Form fill={NO_FILL} />);
        expect(played).toEqual([]);
    });

    it("covers the new words at once and blooms one light with a trail on the chip", () => {
        const { container } = fill(FILL);
        expect(container.querySelectorAll(".fill-light-orb")).toHaveLength(1);
        expect(container.querySelectorAll(".fill-light-trail")).toHaveLength(3);
        expect(translate(orbFlights()[0].keyframes[0])).toEqual([36, 36]);
        const lags = played.filter((p) => p.element.classList.contains("fill-light-trail")).map((p) => p.options.delay);
        expect(lags).toEqual([16, 32, 48]);
        for (const field of ["customer_name", "phone"]) {
            expect(on(field, "veil")?.keyframes[0]).toMatchObject({ opacity: 1, "--fill-wipe": "-35%" });
        }
    });

    it("hops field to field, clearing each one's words from where it lands", async () => {
        instant = true;
        const { container } = fill(FILL);
        await flush();
        // Bloom, a hop to each field, then the fade.
        expect(orbFlights()).toHaveLength(4);
        // The name is Arabic, so the light lands at its right end (12px padding + 80px of words);
        // the phone number reads from the left.
        expect(landingsOf(orbFlights()).slice(1, 3)).toEqual([[92, 118], [12, 178]]);
        const clears = played.filter((p) => p.element.hasAttribute("data-fill-veil") && p.options.fill === "both");
        expect(clears.map((p) => p.element.getAttribute("data-fill-veil"))).toEqual(["customer_name", "phone"]);
        expect(clears.map((p) => (p.element as HTMLElement).dataset.side)).toEqual(["right", "left"]);
        const rings = played.filter((p) => p.element.hasAttribute("data-fill-ring"));
        expect(rings.map((p) => p.options.delay)).toEqual(clears.map((p) => p.options.delay));
        // Once it has all played, the light and the covers are gone.
        expect(container.querySelector(".fill-light-layer")?.children).toHaveLength(0);
        expect(played.filter((p) => p.options.duration === 60_000).every((p) => p.cancel.mock.calls.length > 0)).toBe(true);
    });

    it("finds a field where it is when the light leaves for it", async () => {
        fill(FILL);
        // The customer's record loads in and pushes the phone down mid-flight.
        const wrapper = screen.getByTestId("phone");
        place(wrapper, 0, 220, 280, 36);
        place(wrapper.querySelector("input") as HTMLInputElement, 0, 220, 280, 36);
        instant = true;
        orbFlights()[0].finish();
        await flush();
        expect(landingsOf(orbFlights())[2]).toEqual([12, 238]);
    });

    it("lands on the choice now picked in a set of choices", async () => {
        instant = true;
        const view = render(
            <div data-testid="scroller">
                <FillLight fill={NO_FILL} />
                <div data-testid="pay" className="relative isolate">
                    <button type="button" aria-pressed={false}>cod</button>
                    <button type="button" aria-pressed>prepaid</button>
                    <FillMark field="payment_status" />
                </div>
            </div>,
        );
        place(screen.getByTestId("scroller"), 0, 0, 600, 400);
        place(screen.getByTestId("pay"), 0, 200, 200, 30);
        place(screen.getByText("prepaid"), 100, 200, 80, 30);
        view.rerender(
            <div data-testid="scroller">
                <FillLight fill={{ run: 1, source: "voice", fields: ["payment_status"] }} />
                <div data-testid="pay" className="relative isolate">
                    <button type="button" aria-pressed={false}>cod</button>
                    <button type="button" aria-pressed>prepaid</button>
                    <FillMark field="payment_status" />
                </div>
            </div>,
        );
        await flush();
        expect(translate(orbFlights()[0].keyframes[0])).toEqual([140, 215]);
        expect((on("payment_status", "ring")?.element as HTMLElement).style.inset).toBe("0px 20px 0px 100px");
        expect(on("payment_status", "veil")).toBeUndefined();
    });

    it("skips a field scrolled out of sight", async () => {
        instant = true;
        fill(FILL, 900);
        await flush();
        expect(on("customer_name", "ring")).toBeDefined();
        expect(on("phone", "ring")).toBeUndefined();
        expect(on("phone", "veil")).toBeUndefined();
    });

    it("starts on the first field when the chip is out of sight", () => {
        fill(FILL, 160, false);
        expect(translate(orbFlights()[0].keyframes[0])).toEqual([92, 118]);
    });

    it("plays once per fill, not again when the form re-renders", () => {
        const { rerender } = fill(FILL);
        const first = played.length;
        rerender(<Form fill={FILL} />);
        expect(played).toHaveLength(first);
        rerender(<Form fill={{ ...FILL, run: 2 }} />);
        expect(played.length).toBeGreaterThan(first);
        expect(played.slice(0, first).every((p) => p.cancel.mock.calls.length > 0)).toBe(true);
    });

    it("clears the light away when the form closes", () => {
        const { container, unmount } = fill(FILL);
        const layer = container.querySelector(".fill-light-layer");
        unmount();
        expect(layer?.children).toHaveLength(0);
    });

    it("stays still for people who turn animations off", () => {
        calm = true;
        fill(FILL);
        expect(played).toEqual([]);
    });
});
