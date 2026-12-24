// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { GUIDE_LINES } from "@/lib/merchant-guide/script";
import type { FoundationStatus } from "@/lib/merchant-guide/foundation";
import { GuideFindProduct } from "./guide-find-product";
import type { GuideTourRecord } from "@/lib/merchant-guide/progress";

const nav = vi.hoisted(() => ({ pathname: "/products/new", push: vi.fn() }));

vi.mock("next/navigation", () => ({
    usePathname: () => nav.pathname,
    useRouter: () => ({ push: nav.push }),
}));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));
vi.mock("@/hooks/use-sidebar-collapsed", () => ({ useSidebarCollapsed: () => false }));

// jsdom lays nothing out: every element gets a box, so "on screen" means "in the page".
const realRect = HTMLElement.prototype.getBoundingClientRect;
beforeEach(() => {
    HTMLElement.prototype.getBoundingClientRect = () => DOMRect.fromRect({ x: 40, y: 40, width: 120, height: 32 });
    HTMLElement.prototype.scrollIntoView = () => {};
    // The caption reads along word by word; reduced motion shows it whole.
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: true, media: query }) as MediaQueryList);
    nav.pathname = "/products/new";
    nav.push.mockReset();
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    HTMLElement.prototype.getBoundingClientRect = realRect;
});

const STATUS: FoundationStatus = { shop: true, product: true, open: false };
/** Short enough for a test, long enough to see the light stay off first. */
const HINT_MS = 300;

function renderPractice(page: ReactNode, record: GuideTourRecord | undefined, onRecord = vi.fn()) {
    const props = {
        status: STATUS,
        locale: "en" as const,
        soundOn: false,
        onToggleSound: () => {},
        pillLeft: 16,
        saving: false,
        onRecord,
        onBack: () => {},
        hintAfterMs: HINT_MS,
    };
    const view = render(
        <>
            {page}
            <GuideFindProduct record={record} {...props} />
        </>,
    );
    const rerender = (next: GuideTourRecord | undefined) =>
        view.rerender(
            <>
                {page}
                <GuideFindProduct record={next} {...props} />
            </>,
        );
    return { onRecord, rerender };
}

const caption = (): string => screen.getByTestId("merchant-guide-card").querySelector("p")?.textContent?.trim() ?? "";
const line = (id: keyof typeof GUIDE_LINES): string => GUIDE_LINES[id].en;

describe("GuideFindProduct: from Orders to a second product, alone", () => {
    it("starts by taking the merchant to Orders", () => {
        const { onRecord } = renderPractice(null, undefined);
        expect(caption()).toBe(line("practice.intro"));
        fireEvent.click(screen.getByTestId("merchant-guide-next"));
        expect(nav.push).toHaveBeenCalledWith("/orders");
        expect(onRecord).toHaveBeenCalledWith({ started_at: expect.any(String) });
    });

    it("keeps the light off while the merchant tries, then lights the next click", async () => {
        nav.pathname = "/orders";
        renderPractice(<a data-guide="nav-products" />, { started_at: "2026-11-28T10:00:00Z" });
        expect(caption()).toBe(line("practice.find"));
        expect(screen.queryByTestId("merchant-guide-spot")).toBeNull();
        expect(screen.queryByTestId("merchant-guide-next")).toBeNull();
        await waitFor(() => expect(screen.getByTestId("merchant-guide-spot").dataset.raised).toBe("true"));
        expect(caption()).toBe(line("route.products"));
    });

    it("doesn't end on the products list: there it waits for «إضافة منتج», with its own line (Ali, 16 Dec)", async () => {
        nav.pathname = "/products";
        renderPractice(<button type="button" data-guide="products-add" />, { started_at: "2026-11-28T10:00:00Z" });
        expect(caption()).toBe(line("practice.find"));
        expect(screen.queryByTestId("merchant-guide-step-done")).toBeNull();
        expect(screen.queryByTestId("merchant-guide-next")).toBeNull();
        await waitFor(() => expect(caption()).toBe(line("practice.add")));
    });

    it("ticks on the new product's page, stays done after the save, and Next finishes", () => {
        nav.pathname = "/orders";
        const started = { started_at: "2026-11-28T10:00:00Z" };
        const { onRecord, rerender } = renderPractice(null, started);
        nav.pathname = "/products/new";
        rerender(started);
        expect(caption()).toBe(line("practice.found"));
        expect(screen.getByTestId("merchant-guide-step-done")).toBeTruthy();
        // Saved once, so a reload on the way keeps it.
        expect(onRecord).toHaveBeenCalledTimes(1);
        expect(onRecord).toHaveBeenCalledWith({ ...started, seen: ["add-product"] });
        // The editor moves on after the save: still done.
        nav.pathname = "/products";
        rerender(started);
        expect(caption()).toBe(line("practice.found"));
        fireEvent.click(screen.getByTestId("merchant-guide-next"));
        expect(onRecord).toHaveBeenLastCalledWith({ started_at: started.started_at, done_at: expect.any(String) });
    });

    it("keeps a saved arrival after a reload", () => {
        nav.pathname = "/orders";
        renderPractice(null, { started_at: "2026-11-28T10:00:00Z", seen: ["add-product"] });
        expect(caption()).toBe(line("practice.found"));
    });

    it("doesn't tick the new product's page it starts from while Orders is still opening", () => {
        nav.pathname = "/products/new";
        const { rerender } = renderPractice(null, undefined);
        fireEvent.click(screen.getByTestId("merchant-guide-next"));
        expect(nav.push).toHaveBeenCalledWith("/orders");
        // The saved start comes back before the page changes.
        const started = { started_at: "2026-11-28T10:00:00Z" };
        rerender(started);
        expect(caption()).toBe(line("practice.intro"));
        nav.pathname = "/orders";
        rerender(started);
        expect(caption()).toBe(line("practice.find"));
        nav.pathname = "/products/new";
        rerender(started);
        expect(caption()).toBe(line("practice.found"));
    });

    it("counts the new product's page after the guide starts over on the way (Ali, 28 Nov: it sent him back to Orders)", () => {
        // The guide waits while Orders loads its list, so it can start over
        // there, or the page reloads: what it knew in between is gone.
        nav.pathname = "/products/new";
        renderPractice(null, { started_at: "2026-11-28T10:00:00Z" });
        expect(caption()).toBe(line("practice.found"));
        expect(screen.getByTestId("merchant-guide-step-done")).toBeTruthy();
        expect(nav.push).not.toHaveBeenCalled();
    });

    it("opened again after it was done, starts from its first card and doesn't save a new start", () => {
        nav.pathname = "/products";
        const done = { started_at: "2026-11-28T10:00:00Z", done_at: "2026-11-28T10:01:00Z", seen: ["add-product"] };
        const onStartAgain = vi.fn();
        const onRecord = vi.fn();
        render(
            <GuideFindProduct
                record={done}
                status={STATUS}
                locale="en"
                soundOn={false}
                onToggleSound={() => {}}
                pillLeft={16}
                saving={false}
                onRecord={onRecord}
                onStartAgain={onStartAgain}
                onBack={() => {}}
            />,
        );
        expect(caption()).toBe(line("practice.intro"));
        fireEvent.click(screen.getByTestId("merchant-guide-next"));
        expect(onStartAgain).toHaveBeenCalled();
        expect(onRecord).not.toHaveBeenCalled();
        expect(nav.push).toHaveBeenCalledWith("/orders");
    });

    it("a practice started over survives its card mounting again on Orders", () => {
        nav.pathname = "/orders";
        const done = { started_at: "2026-11-28T10:00:00Z", done_at: "2026-11-28T10:01:00Z", seen: ["add-product"] };
        render(
            <GuideFindProduct
                record={done}
                status={STATUS}
                locale="en"
                soundOn={false}
                onToggleSound={() => {}}
                pillLeft={16}
                saving={false}
                onRecord={() => {}}
                startedAgain
                onBack={() => {}}
            />,
        );
        expect(caption()).toBe(line("practice.find"));
    });
});
