/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { GUIDE_LINES } from "@/lib/merchant-guide/script";
import type { FoundationStatus } from "@/lib/merchant-guide/foundation";
import { GuideOpenShop } from "./guide-open-shop";
import { useGuideSetup, type GuideOpenRequest } from "./guide-setup-store";

const TENANT = "11111111-1111-4111-8111-111111111111";
const READY: FoundationStatus = { shop: true, product: true, open: false };
const PRODUCT = { name: "Oud Royal", imageUrl: "https://cdn.example/oud.jpg", price: 35000 };

beforeEach(() => {
    // jsdom has no matchMedia, and the caption's voice reads it 300 ms after each
    // line (use-guide-voice). Reduced motion lights the caption at once.
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("prefers-reduced-motion"), media: query }) as MediaQueryList);
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    useGuideSetup.setState({ folded: null });
});

function renderOpen(publish: GuideOpenRequest["publish"], more: { onBack?: () => void; onOpened?: () => void } = {}) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidate = vi.spyOn(client, "invalidateQueries");
    const onOpened = more.onOpened ?? vi.fn();
    render(
        <QueryClientProvider client={client}>
            <GuideOpenShop
                tenantId={TENANT}
                request={{ name: "Perfume House", logoUrl: "https://cdn.example/logo.png", publish }}
                firstProduct={PRODUCT}
                status={READY}
                locale="en"
                soundOn={false}
                onToggleSound={() => {}}
                pillLeft={16}
                onBack={more.onBack ?? (() => {})}
                onOpened={onOpened}
            />
        </QueryClientProvider>,
    );
    return { invalidate, onOpened };
}

const caption = (): string => screen.getByTestId("merchant-guide-card").querySelector("p")?.textContent?.trim() ?? "";
const openButton = (): HTMLButtonElement => screen.getByTestId("merchant-guide-next") as HTMLButtonElement;

describe("GuideOpenShop: the last step opens the shop from the guide's card", () => {
    it("shows what goes live: the name, the logo and the first product with its price", () => {
        renderOpen(vi.fn());
        expect(caption()).toBe(GUIDE_LINES["open.confirm"].en);
        const bar = screen.getByTestId("merchant-guide-shop-bar");
        expect(bar.textContent).toContain("Perfume House");
        expect(bar.querySelector("img")?.getAttribute("src")).toBe("https://cdn.example/logo.png");
        const product = screen.getByTestId("merchant-guide-open-product");
        expect(product.textContent).toContain("Oud Royal");
        expect(product.textContent).toMatch(/35,000/);
        expect(openButton().textContent).toBe("guide.open.go");
    });

    it("opens the shop, reads the shop again at once, and hands over to the finish card", async () => {
        const publish = vi.fn(async () => true);
        const { invalidate, onOpened } = renderOpen(publish);
        fireEvent.click(openButton());
        await waitFor(() => expect(onOpened).toHaveBeenCalledTimes(1));
        expect(publish).toHaveBeenCalledTimes(1);
        expect(invalidate).toHaveBeenCalledWith({ queryKey: ["merchant-guide-shop", TENANT] });
    });

    it("holds the button while it opens", async () => {
        let finish: (ok: boolean) => void = () => {};
        renderOpen(() => new Promise<boolean>((resolve) => (finish = resolve)));
        fireEvent.click(openButton());
        await waitFor(() => expect(openButton().disabled).toBe(true));
        expect(openButton().textContent).toBe("guide.open.going");
        finish(true);
    });

    it("says so when the shop didn't open, and lets the merchant try again", async () => {
        const publish = vi.fn(async () => false);
        const { onOpened } = renderOpen(publish);
        fireEvent.click(openButton());
        await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("guide.open.failed"));
        expect(openButton().disabled).toBe(false);
        expect(onOpened).not.toHaveBeenCalled();
    });

    it("«رجوع» goes back to the editor without publishing", () => {
        const publish = vi.fn();
        const onBack = vi.fn();
        renderOpen(publish, { onBack });
        fireEvent.click(screen.getByTestId("merchant-guide-back"));
        expect(onBack).toHaveBeenCalledTimes(1);
        expect(publish).not.toHaveBeenCalled();
    });
});

describe("GuideOpenShop: folded into its pill", () => {
    it("stays folded when the guide comes back on another page, and opens again from its pill", () => {
        renderOpen(vi.fn());
        fireEvent.click(screen.getByRole("button", { name: "guide.minimize" }));
        expect(screen.queryByTestId("merchant-guide-card")).toBeNull();
        // The guide unmounts while Orders loads, and on pages without it.
        cleanup();
        renderOpen(vi.fn());
        expect(screen.queryByTestId("merchant-guide-card")).toBeNull();
        fireEvent.click(screen.getByTestId("merchant-guide-pill"));
        expect(screen.getByTestId("merchant-guide-card")).toBeTruthy();
        cleanup();
        renderOpen(vi.fn());
        expect(screen.getByTestId("merchant-guide-card")).toBeTruthy();
    });
});
