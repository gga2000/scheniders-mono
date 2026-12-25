/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { GuideDone } from "./guide-done";

const phone = vi.hoisted(() => ({ is: false }));
const shop = vi.hoisted(() => ({ resolved: true }));
const toDataURL = vi.hoisted(() => vi.fn(async (url: string) => `data:image/png;base64,${btoa(url)}`));

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => phone.is }));
vi.mock("@/hooks/use-storefront-url", () => ({ useStorefrontUrlState: (slug: string) => ({ url: `https://${slug}.usefermi.com`, resolved: shop.resolved }) }));
vi.mock("@/components/shared/live-shop-phone", () => ({ LiveShopPhone: ({ url }: { url: string | null }) => <div data-testid="shop">{url}</div> }));
vi.mock("qrcode", () => ({ toDataURL }));

beforeEach(() => {
    phone.is = false;
    shop.resolved = true;
    toDataURL.mockClear();
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("prefers-reduced-motion"), media: query, addListener: () => undefined, removeListener: () => undefined, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList);
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

function show() {
    const calls = { onClose: vi.fn(), onFirstOrder: vi.fn() };
    render(<GuideDone locale="en" slug="noon" tenantId="t" shopName="Noon" soundOn={false} onToggleSound={() => undefined} {...calls} />);
    return calls;
}

describe("GuideDone: the shop is open", () => {
    it("shows the real shop, a code that opens it, and its link", async () => {
        show();
        expect(screen.getByTestId("shop").textContent).toBe("https://noon.usefermi.com");
        const code = await screen.findByTestId("merchant-guide-done-code");
        expect(code.getAttribute("src")).toBe(`data:image/png;base64,${btoa("https://noon.usefermi.com")}`);
        expect((document.querySelector("input[readonly]") as HTMLInputElement).value).toBe("noon.usefermi.com");
        expect(screen.getByTestId("merchant-guide-open-shop").getAttribute("href")).toBe("https://noon.usefermi.com");
    });

    it("copies the whole address, not the short one on show", async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
        show();
        fireEvent.click(screen.getByTestId("merchant-guide-copy-link"));
        await waitFor(() => expect(writeText).toHaveBeenCalledWith("https://noon.usefermi.com"));
    });

    it("makes no code from an address that may still change", () => {
        shop.resolved = false;
        show();
        expect(screen.getByTestId("shop").textContent).toBe("");
        expect(toDataURL).not.toHaveBeenCalled();
    });

    it("has no code to scan on the phone itself", () => {
        phone.is = true;
        show();
        expect(screen.queryByTestId("merchant-guide-done-code")).toBeNull();
        expect(toDataURL).not.toHaveBeenCalled();
    });

    it("goes on to the first order, or leaves it for later", () => {
        const calls = show();
        fireEvent.click(screen.getByTestId("merchant-guide-done-first-order"));
        fireEvent.click(screen.getByTestId("merchant-guide-done-close"));
        expect(calls.onFirstOrder).toHaveBeenCalledTimes(1);
        expect(calls.onClose).toHaveBeenCalledTimes(1);
    });
});
