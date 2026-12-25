/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { GUIDE_LINES } from "@/lib/merchant-guide/script";
import type { FoundationStatus } from "@/lib/merchant-guide/foundation";
import type { PagedFoundationStep } from "@/lib/merchant-guide/steps";
import { LanguageProvider, loadEnglish } from "@/components/providers/language-provider";
import { GuideFoundationStep } from "./guide-foundation-step";
import { useGuideSetup } from "./guide-setup-store";

const nav = vi.hoisted(() => ({ pathname: "/dashboard", push: vi.fn() }));
const layout = vi.hoisted(() => ({ phone: false, collapsed: false }));

vi.mock("next/navigation", () => ({
    usePathname: () => nav.pathname,
    useRouter: () => ({ push: nav.push }),
}));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => layout.phone }));
vi.mock("@/hooks/use-sidebar-collapsed", () => ({ useSidebarCollapsed: () => layout.collapsed }));

// jsdom lays nothing out: every element gets a box, so "on screen" means "in the page".
const realRect = HTMLElement.prototype.getBoundingClientRect;
beforeEach(() => {
    HTMLElement.prototype.getBoundingClientRect = () => DOMRect.fromRect({ x: 40, y: 40, width: 120, height: 32 });
    HTMLElement.prototype.scrollIntoView = () => {};
    nav.pathname = "/dashboard";
    nav.push.mockReset();
    layout.phone = false;
    layout.collapsed = false;
    useGuideSetup.setState({ productDraft: null });
    // jsdom has no matchMedia, and the caption's voice reads it 300 ms after each
    // line (use-guide-voice). Reduced motion lights the caption at once.
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("prefers-reduced-motion"), media: query }) as MediaQueryList);
});
afterEach(() => {
    cleanup();
    HTMLElement.prototype.getBoundingClientRect = realRect;
    vi.unstubAllGlobals();
});

const OPEN: FoundationStatus = { shop: false, product: false, open: false };

interface More {
    done?: boolean;
    revisit?: boolean;
    onBack?: (() => void) | null;
    onReturn?: () => void;
}

function renderStep(step: PagedFoundationStep, page: ReactNode, more: More = {}) {
    return render(
        <>
            {page}
            <GuideFoundationStep
                step={step}
                done={more.done ?? false}
                revisit={more.revisit ?? more.done ?? false}
                status={OPEN}
                locale="en"
                soundOn={false}
                onToggleSound={() => {}}
                pillLeft={16}
                onBack={more.onBack === undefined ? () => {} : more.onBack}
                onReturn={more.onReturn ?? (() => {})}
            />
        </>,
    );
}

/** The caption lights word by word; the words are all there from the start. */
const caption = (): string => screen.getByTestId("merchant-guide-card").querySelector("p")?.textContent?.trim() ?? "";
const line = (id: keyof typeof GUIDE_LINES): string => GUIDE_LINES[id].en;

describe("GuideFoundationStep: the way to a step", () => {
    it("opens a collapsed menu first, with the light above the sidebar", async () => {
        layout.collapsed = true;
        renderStep("product", <button data-guide="nav-toggle" />);
        await waitFor(() => expect(screen.getByTestId("merchant-guide-spot").dataset.raised).toBe("true"));
        expect(caption()).toBe(line("route.menu"));
        // Outside the app's language provider the card shows its keys.
        expect(screen.getByText("guide.route.waiting")).toBeTruthy();
        expect(screen.queryByTestId("merchant-guide-go")).toBeNull();
    });

    it("explains the empty products page, then lights Add product", async () => {
        nav.pathname = "/products";
        renderStep(
            "product",
            <>
                <div data-guide="products-empty" />
                <button data-guide="products-add" />
            </>,
        );
        await waitFor(() => expect(caption()).toBe(line("route.productsEmpty")));
        fireEvent.click(screen.getByTestId("merchant-guide-next"));
        await waitFor(() => expect(caption()).toBe(line("route.productsAdd")));
        expect(screen.queryByTestId("merchant-guide-next")).toBeNull();
    });

    it("skips the empty-page line when the shop already has products", async () => {
        nav.pathname = "/products";
        renderStep("product", <button data-guide="products-add" />);
        await waitFor(() => expect(caption()).toBe(line("route.productsAdd")));
    });

    it("on a phone lights the menu button until the menu is open", async () => {
        layout.phone = true;
        const { rerender } = renderStep("open", <button data-guide="nav-menu" />);
        await waitFor(() => expect(caption()).toBe(line("route.menuPhone")));
        rerender(
            <>
                <button data-guide="nav-menu" />
                <a data-guide="nav-store" />
                <GuideFoundationStep
                    step="open"
                    done={false}
                    revisit={false}
                    status={OPEN}
                    locale="en"
                    soundOn={false}
                    onToggleSound={() => {}}
                    pillLeft={16}
                    onBack={null}
                    onReturn={() => {}}
                />
            </>,
        );
        await waitFor(() => expect(caption()).toBe(line("route.store")));
    });
});

describe("GuideFoundationStep: going back", () => {
    beforeAll(async () => {
        await loadEnglish();
        localStorage.setItem("schneiders_language", "en");
    });

    it("says «Back» on the button, and switches it off only when there is nowhere to go", () => {
        render(
            <LanguageProvider>
                <GuideFoundationStep
                    step="product"
                    done={false}
                    revisit={false}
                    status={OPEN}
                    locale="en"
                    soundOn={false}
                    onToggleSound={() => {}}
                    pillLeft={16}
                    onBack={() => {}}
                    onReturn={() => {}}
                />
            </LanguageProvider>,
        );
        expect(screen.getByTestId("merchant-guide-back").textContent).toBe("Back");
        expect((screen.getByTestId("merchant-guide-back") as HTMLButtonElement).disabled).toBe(false);
        cleanup();
        renderStep("product", null, { onBack: null });
        expect((screen.getByTestId("merchant-guide-back") as HTMLButtonElement).disabled).toBe(true);
    });

    it("shows the basics across the card's top, and a finished step opens on a tap", () => {
        const openShop = vi.fn();
        render(
            <LanguageProvider>
                <GuideFoundationStep
                    step="product"
                    done={false}
                    revisit={false}
                    status={{ shop: true, product: false, open: false }}
                    locale="en"
                    soundOn={false}
                    onToggleSound={() => {}}
                    pillLeft={16}
                    onBack={() => {}}
                    onReturn={() => {}}
                    track={{
                        labels: true,
                        steps: [
                            { key: "shop", label: "Shop name and logo", state: "done", onOpen: openShop },
                            { key: "product", label: "First product", state: "now" },
                            { key: "open", label: "Open the shop", state: "todo" },
                        ],
                    }}
                />
            </LanguageProvider>,
        );
        expect(screen.getByTestId("merchant-guide-track-product").dataset.state).toBe("now");
        expect(screen.getByTestId("merchant-guide-track-open").querySelector("button")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Back to: Shop name and logo" }));
        expect(openShop).toHaveBeenCalledTimes(1);
    });

    it("walks the product's fields back, then the step before", async () => {
        nav.pathname = "/products/new";
        const onBack = vi.fn();
        renderStep(
            "product",
            <>
                <div data-guide="product-name" />
                <div data-guide="product-media" />
            </>,
            { onBack },
        );
        await waitFor(() => expect(caption()).toBe(line("product.name")));
        fireEvent.click(screen.getByTestId("merchant-guide-next"));
        await waitFor(() => expect(caption()).toBe(line("product.photo")));
        fireEvent.click(screen.getByTestId("merchant-guide-back"));
        await waitFor(() => expect(caption()).toBe(line("product.name")));
        expect(onBack).not.toHaveBeenCalled();
        fireEvent.click(screen.getByTestId("merchant-guide-back"));
        expect(onBack).toHaveBeenCalledTimes(1);
    });

    it("a finished step says so, and Next returns to where the merchant stopped", async () => {
        const onReturn = vi.fn();
        renderStep("open", <a data-guide="nav-store" />, { done: true, onReturn });
        await waitFor(() => expect(caption()).toBe(line("route.store")));
        expect(screen.getByTestId("merchant-guide-step-done")).toBeTruthy();
        fireEvent.click(screen.getByTestId("merchant-guide-next"));
        expect(onReturn).toHaveBeenCalledTimes(1);
    });

    it("a finished first product leads to the list, not to a second new product", async () => {
        nav.pathname = "/products";
        renderStep("product", <button data-guide="products-add" />, { done: true });
        await waitFor(() => expect(caption()).toBe(line("step.doneAgain")));
        expect(screen.queryByTestId("merchant-guide-spot")).toBeNull();
    });
});

describe("GuideFoundationStep: a menu item cut off by the menu's own list", () => {
    it("is scrolled into view though it is inside the window", async () => {
        const scrolled = vi.fn();
        HTMLElement.prototype.scrollIntoView = scrolled;
        HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
            // The list ends at 400, the item sits at 500, the window is 768 tall.
            return this.dataset.testid === "menu-list"
                ? DOMRect.fromRect({ x: 0, y: 0, width: 200, height: 400 })
                : DOMRect.fromRect({ x: 0, y: 500, width: 200, height: 40 });
        };
        renderStep(
            "open",
            <nav data-testid="menu-list" style={{ overflowY: "auto" }}>
                <a data-guide="nav-store" />
            </nav>,
        );
        await waitFor(() => expect(caption()).toBe(line("route.store")));
        await waitFor(() => expect(scrolled).toHaveBeenCalled());
    });
});

describe("GuideFoundationStep: the first product walks itself", () => {
    it("keeps the light on the field being typed in, and moves on once the merchant leaves it", async () => {
        nav.pathname = "/products/new";
        renderStep(
            "product",
            <>
                <div data-guide="product-name">
                    <input aria-label="name" />
                </div>
                <div data-guide="product-media" />
            </>,
        );
        await waitFor(() => expect(caption()).toBe(line("product.name")));
        const input = screen.getByLabelText("name");
        act(() => input.focus());
        // The first letter fills the name: the light stays while typing goes on (Ali, 28 Nov).
        act(() => useGuideSetup.setState({ productDraft: { name: "u", imageUrl: "", price: 0, stock: 0 } }));
        expect(caption()).toBe(line("product.name"));
        act(() => input.blur());
        await waitFor(() => expect(caption()).toBe(line("product.photo")));
    });

    it("Next while typing goes to the next field, never past it", async () => {
        nav.pathname = "/products/new";
        renderStep(
            "product",
            <>
                <div data-guide="product-price">
                    <input aria-label="price" />
                </div>
                <div data-guide="product-stock" />
                <button data-guide="product-save" />
            </>,
        );
        act(() => screen.getByLabelText("price").focus());
        act(() => useGuideSetup.setState({ productDraft: { name: "u", imageUrl: "u.webp", price: 25000, stock: 0 } }));
        await waitFor(() => expect(caption()).toBe(line("product.price")));
        const next = screen.getByTestId("merchant-guide-next");
        // A real press takes the focus from the field first, unless the button refuses it.
        if (fireEvent.mouseDown(next)) act(() => screen.getByLabelText("price").blur());
        fireEvent.click(next);
        await waitFor(() => expect(caption()).toBe(line("product.stock")));
    });

    it("a product saved with no stock is finished on its own page", async () => {
        nav.pathname = "/products/abc/edit";
        useGuideSetup.setState({ productDraft: { name: "u", imageUrl: "u.webp", price: 25000, stock: 0 } });
        renderStep(
            "product",
            <>
                <a data-guide="nav-products" />
                <div data-guide="product-stock" />
                <button data-guide="product-save" />
            </>,
        );
        await waitFor(() => expect(caption()).toBe(line("product.stock")));
        act(() => useGuideSetup.setState({ productDraft: { name: "u", imageUrl: "u.webp", price: 25000, stock: 5 } }));
        await waitFor(() => expect(caption()).toBe(line("product.save")));
    });

    it("a complete product just saved is not walked again on its page", async () => {
        nav.pathname = "/products/abc/edit";
        useGuideSetup.setState({ productDraft: { name: "u", imageUrl: "u.webp", price: 25000, stock: 5 } });
        renderStep("product", <a data-guide="nav-products" />);
        await waitFor(() => expect(caption()).toBe(line("route.products")));
    });
});

