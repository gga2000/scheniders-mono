/// <reference types="vitest/globals" />
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import {
    FILL_STAGGER_MS,
    FillEffect,
    fillEffectFor,
    filledFields,
    fillStyleFromSearch,
    NO_FILL,
    type AutoFill,
    type FillEffectProps,
} from "./fill-effect";

interface Played {
    element: Element;
    keyframes: Keyframe[];
    options: KeyframeAnimationOptions;
    cancel: ReturnType<typeof vi.fn>;
}

let played: Played[] = [];
let calm = false;

beforeEach(() => {
    played = [];
    calm = false;
    Object.defineProperty(window, "matchMedia", {
        configurable: true,
        value: (query: string) => ({ matches: calm && query.includes("reduce"), media: query }),
    });
    Element.prototype.animate = function (this: Element, keyframes: Keyframe[] | PropertyIndexedKeyframes | null, options?: number | KeyframeAnimationOptions) {
        const cancel = vi.fn();
        played.push({ element: this, keyframes: keyframes as Keyframe[], options: options as KeyframeAnimationOptions, cancel });
        return { cancel, finished: new Promise(() => {}) } as unknown as Animation;
    };
    window.history.replaceState(null, "", "/orders");
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    document.querySelectorAll(".fill-light-orb").forEach((orb) => orb.remove());
});

function Field(props: FillEffectProps) {
    return (
        <div className="relative isolate">
            <input defaultValue="حيدر كاظم" />
            <FillEffect {...props} />
        </div>
    );
}

const byClass = (name: string) => played.filter((p) => p.element.classList.contains(name));

describe("filledFields", () => {
    it("keeps the fields a fill wrote, in the order they animate", () => {
        expect(filledFields({ notes: "قطعتين", phone: "07701234567", customer_name: " ", city: "بغداد" })).toEqual(["phone", "city", "notes"]);
    });
});

describe("fillStyleFromSearch", () => {
    it("is glow unless ?fill=a or ?fill=c picks another", () => {
        expect(fillStyleFromSearch("")).toBe("glow");
        expect(fillStyleFromSearch("?fill=b")).toBe("glow");
        expect(fillStyleFromSearch("?search=x&fill=a")).toBe("type");
        expect(fillStyleFromSearch("?fill=c")).toBe("light");
    });
});

describe("fillEffectFor", () => {
    const fill: AutoFill = { run: 3, source: "image", fields: ["customer_name", "city"] };
    it("gives a filled field its place and a missed one none", () => {
        expect(fillEffectFor(fill, "city")).toEqual({ run: 3, order: 1, source: "image" });
        expect(fillEffectFor(fill, "notes")).toEqual({ run: 3, order: null, source: "image" });
    });
});

describe("FillEffect", () => {
    it("stays still before the first fill", () => {
        render(<Field {...fillEffectFor(NO_FILL, "customer_name")} />);
        expect(played).toEqual([]);
    });

    it("glows (b) by default, waiting its turn, with the words covered until then", () => {
        render(<Field run={1} order={2} source="voice" />);
        const delay = 2 * FILL_STAGGER_MS.glow;
        expect(byClass("fill-glow-ring")[0].options.delay).toBe(delay);
        expect(byClass("fill-glow-halo")[0].options.delay).toBe(delay);
        const veil = byClass("fill-glow-veil")[0];
        expect(veil.options).toMatchObject({ delay, fill: "backwards" });
        expect(veil.keyframes[0]).toMatchObject({ opacity: 1, "--fill-wipe": "-30%" });
    });

    it("plays once per fill, not again when the merchant types", () => {
        const { rerender } = render(<Field run={1} order={0} source="voice" />);
        const first = played.length;
        rerender(<Field run={1} order={0} source="voice" />);
        expect(played).toHaveLength(first);
        rerender(<Field run={2} order={0} source="voice" />);
        expect(played).toHaveLength(first * 2);
        expect(played.slice(0, first).every((p) => p.cancel.mock.calls.length === 1)).toBe(true);
    });

    it("skips a field the fill did not write", () => {
        render(<Field run={1} order={null} source="voice" />);
        expect(played).toEqual([]);
    });

    it("stays still for people who turn animations off", () => {
        calm = true;
        render(<Field run={1} order={0} source="voice" />);
        expect(played).toEqual([]);
    });

    it("types the words in (a), restoring the field afterwards", () => {
        window.history.replaceState(null, "", "/orders?fill=a");
        vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(DOMRect.fromRect({ x: 0, y: 0, width: 240, height: 36 }));
        vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ font: "", measureText: () => ({ width: 80 }) } as unknown as CanvasRenderingContext2D);
        const { container, unmount } = render(<Field run={1} order={1} source="voice" />);
        const input = container.querySelector("input");
        const typing = played.find((p) => p.element === input);
        expect(typing?.options).toMatchObject({ delay: FILL_STAGGER_MS.type, easing: "steps(9, end)", fill: "backwards" });
        expect(input?.style.backgroundColor).toBe("transparent");
        unmount();
        expect(input?.getAttribute("style")).toBeNull();
    });

    it("sends a light from the chip that heard the order (c), and clears it away", () => {
        window.history.replaceState(null, "", "/orders?fill=c");
        const chip = document.createElement("div");
        chip.dataset.fillOrigin = "voice";
        document.body.append(chip);
        const { unmount } = render(<Field run={1} order={0} source="voice" />);
        const orb = document.querySelector(".fill-light-orb");
        expect(orb).not.toBeNull();
        expect(played.some((p) => p.element === orb)).toBe(true);
        expect(byClass("fill-glow-veil")[0].options.delay).toBeGreaterThan(0);
        unmount();
        expect(document.querySelector(".fill-light-orb")).toBeNull();
        chip.remove();
    });
});
