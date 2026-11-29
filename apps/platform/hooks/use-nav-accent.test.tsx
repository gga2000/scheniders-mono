import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { setNavAccent, useNavAccent } from "./use-nav-accent";
import { NAV_ACCENT_SCRIPT, parseNavAccent } from "@/lib/nav-accent";

/**
 * The sidebar's logo mark and open-page highlight follow --nav-accent: neon
 * yellow by default, Fermi red when `data-accent="fermi"` is on <html>.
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
    it("is Neon until the merchant picks Fermi white", () => {
        act(() => root.render(<Picked />));
        expect(container.textContent).toBe("neon");
        expect(html.hasAttribute("data-accent")).toBe(false);
    });

    it("picking Fermi white marks <html>, saves it and updates the picker; Neon takes it back off", () => {
        act(() => root.render(<Picked />));
        act(() => setNavAccent("fermi"));
        expect(html.getAttribute("data-accent")).toBe("fermi");
        expect(localStorage.getItem("navAccent")).toBe("fermi");
        expect(container.textContent).toBe("fermi");

        act(() => setNavAccent("neon"));
        expect(html.hasAttribute("data-accent")).toBe(false);
        expect(container.textContent).toBe("neon");
    });

    it("the head script puts a saved Fermi white on <html> before React runs", () => {
        localStorage.setItem("navAccent", "fermi");
        new Function(NAV_ACCENT_SCRIPT)();
        expect(html.getAttribute("data-accent")).toBe("fermi");
    });

    it("the head script leaves the default alone, saved or unknown", () => {
        for (const saved of ["neon", "something-old"]) {
            localStorage.setItem("navAccent", saved);
            new Function(NAV_ACCENT_SCRIPT)();
            expect(html.hasAttribute("data-accent")).toBe(false);
        }
        expect(parseNavAccent("something-old")).toBe("neon");
    });
});
