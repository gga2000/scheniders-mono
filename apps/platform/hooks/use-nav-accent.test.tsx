import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { setNavAccent, useNavAccent } from "./use-nav-accent";
import { NAV_ACCENT_SCRIPT, parseNavAccent } from "@/lib/nav-accent";

/**
 * The sidebar's logo mark and open-page highlight follow --nav-accent, which
 * the `data-accent` attribute on <html> switches between Fermi red and Neon.
 */

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Picked() {
    return <span>{useNavAccent()}</span>;
}

let container: HTMLDivElement;
let root: Root;
const html = document.documentElement;

beforeEach(() => {
    localStorage.clear();
    html.removeAttribute("data-accent");
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
});

afterEach(() => {
    act(() => root.unmount());
    container.remove();
});

describe("sidebar accent", () => {
    it("is Fermi red until the merchant picks Neon", () => {
        act(() => root.render(<Picked />));
        expect(container.textContent).toBe("fermi");
        expect(html.hasAttribute("data-accent")).toBe(false);
    });

    it("picking Neon marks <html>, saves it and updates the picker; Fermi takes it back off", () => {
        act(() => root.render(<Picked />));
        act(() => setNavAccent("neon"));
        expect(html.getAttribute("data-accent")).toBe("neon");
        expect(localStorage.getItem("navAccent")).toBe("neon");
        expect(container.textContent).toBe("neon");

        act(() => setNavAccent("fermi"));
        expect(html.hasAttribute("data-accent")).toBe(false);
        expect(container.textContent).toBe("fermi");
    });

    it("the head script puts a saved Neon on <html> before React runs", () => {
        localStorage.setItem("navAccent", "neon");
        new Function(NAV_ACCENT_SCRIPT)();
        expect(html.getAttribute("data-accent")).toBe("neon");
    });

    it("the head script leaves the default alone", () => {
        localStorage.setItem("navAccent", "something-old");
        new Function(NAV_ACCENT_SCRIPT)();
        expect(html.hasAttribute("data-accent")).toBe(false);
        expect(parseNavAccent("something-old")).toBe("fermi");
    });
});
