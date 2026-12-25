/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { StoreConfigV2 } from "@scheniders/shared";
import { GUIDE_LINES } from "@/lib/merchant-guide/script";
import type { FoundationStatus } from "@/lib/merchant-guide/foundation";
import { GuideShopStep } from "./guide-shop-step";

const upload = vi.hoisted(() => vi.fn<(tenantId: string, file: File, name: string) => Promise<string>>());
// jsdom can't draw a picture smaller: a big logo's shrinking is told what to give back (the
// shrinking itself: lib/tenant-asset-upload.test.ts). Small files go through it untouched.
const shrink = vi.hoisted(() => vi.fn<(file: File) => Promise<File>>());
vi.mock("@/lib/tenant-asset-upload", async (importOriginal) => {
    const real = await importOriginal<typeof import("@/lib/tenant-asset-upload")>();
    shrink.mockImplementation(real.shrinkLogo);
    return { ...real, uploadTenantAsset: upload, shrinkLogo: shrink };
});

// The card saves through the shop's one name-and-logo save (lib/shop-identity).
vi.mock("@/lib/authed-fetch", () => ({
    authedFetch: (input: string, init: RequestInit) => fetch(input, init),
}));

// jsdom draws nothing: the file only says which logo of which name it is.
vi.mock("@/lib/merchant-guide/draw-name-logo", () => ({
    drawNameLogo: () => undefined,
    nameLogoFile: async (id: string, name: string) => new File(["x"], `${id}-${name}.png`, { type: "image/png" }),
}));

const toastError = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ toast: Object.assign(vi.fn(), { error: toastError, success: vi.fn() }) }));

/** Each `tenants` row update the card asked the database for: table, row, store id. */
const updates = vi.hoisted(() => vi.fn<(table: string, row: unknown, id: string) => { error: { message: string } | null }>());
vi.mock("@/lib/supabase", () => ({
    supabase: {
        from: (table: string) => ({
            update: (row: unknown) => ({ eq: async (_column: string, id: string) => updates(table, row, id) }),
        }),
    },
}));

const TENANT = "11111111-1111-4111-8111-111111111111";
const LOGO = "https://cdn.example/tenant-assets/logo.png";
const OPEN: FoundationStatus = { shop: false, product: false, open: false };
const SAVED = { success: true, data: { name: "Perfume Palace", set_logo: true, logo_url: LOGO, live: true, draft: false } };
const named = (logo?: string) =>
    ({ brand_kit: { identity: { name: "Perfume House", ...(logo ? { logo_url: logo } : {}) } } }) as unknown as StoreConfigV2;

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
    toastError.mockReset();
    upload.mockReset();
    shrink.mockClear();
    updates.mockReset();
    updates.mockReturnValue({ error: null });
    fetchMock = vi.fn(async () => new Response(JSON.stringify(SAVED), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    // jsdom has no matchMedia, and the caption's voice reads it 300 ms after each
    // line (use-guide-voice). Reduced motion lights the caption at once.
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("prefers-reduced-motion"), media: query }) as MediaQueryList);
    URL.createObjectURL = vi.fn(() => "blob:preview");
    URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

interface More {
    done?: boolean;
    revisit?: boolean;
    logoLater?: boolean;
    onLater?: () => void;
    onReturn?: () => void;
    working?: StoreConfigV2 | null;
    businessName?: string;
}

function renderShop(more: More = {}) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidate = vi.spyOn(client, "invalidateQueries");
    render(
        <QueryClientProvider client={client}>
            <GuideShopStep
                tenantId={TENANT}
                done={more.done ?? false}
                revisit={more.revisit ?? false}
                logoLater={more.logoLater ?? false}
                onLater={more.onLater ?? (() => {})}
                status={OPEN}
                working={more.working === undefined ? named() : more.working}
                businessName={more.businessName ?? "lmi"}
                locale="en"
                soundOn={false}
                onToggleSound={() => {}}
                pillLeft={16}
                onBack={() => {}}
                onReturn={more.onReturn ?? (() => {})}
            />
        </QueryClientProvider>,
    );
    return { invalidate };
}

const caption = (): string => screen.getByTestId("merchant-guide-card").querySelector("p")?.textContent?.trim() ?? "";
const saveButton = (): HTMLButtonElement => screen.getByTestId("merchant-guide-next") as HTMLButtonElement;
const pickLogo = (file: File): void => {
    fireEvent.change(screen.getByTestId("merchant-guide-shop-logo-input"), { target: { files: [file] } });
};
const png = (): File => new File(["x"], "logo.png", { type: "image/png" });
/** The body of each save the card sent. */
const saves = (): { name?: string; logo_url?: string | null }[] =>
    fetchMock.mock.calls.map(([, init]) => JSON.parse((init as RequestInit).body as string));

describe("GuideShopStep: name and logo on the card", () => {
    it("asks right on the card, with the saved name filled in and nothing lit on the page", () => {
        renderShop();
        expect(caption()).toBe(GUIDE_LINES["shop.card"].en);
        expect((screen.getByTestId("merchant-guide-shop-name") as HTMLInputElement).value).toBe("Perfume House");
        expect(screen.queryByTestId("merchant-guide-spot")).toBeNull();
    });

    it("falls back to the signup name when the store has none", () => {
        renderShop({ working: null });
        expect((screen.getByTestId("merchant-guide-shop-name") as HTMLInputElement).value).toBe("lmi");
    });

    it("holds Save until a logo is in, then saves both in one go", async () => {
        upload.mockResolvedValue(LOGO);
        const { invalidate } = renderShop();
        expect(saveButton().disabled).toBe(true);
        fireEvent.change(screen.getByTestId("merchant-guide-shop-name"), { target: { value: "  Perfume   Palace " } });
        pickLogo(png());
        await waitFor(() => expect(saveButton().disabled).toBe(false));
        expect(upload).toHaveBeenCalledWith(TENANT, expect.any(File), "brand-identity-logo");
        fireEvent.click(saveButton());
        await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ["merchant-guide-shop", TENANT] }));
        expect(saves()).toEqual([{ name: "Perfume Palace", logo_url: LOGO }]);
        expect(fetchMock.mock.calls[0][0]).toBe("/api/tenant/identity");
        expect((fetchMock.mock.calls[0][1] as RequestInit).method).toBe("PATCH");
    });

    it("renames the shop itself in the same save, and reads every place that shows its name again", async () => {
        upload.mockResolvedValue(LOGO);
        const { invalidate } = renderShop();
        fireEvent.change(screen.getByTestId("merchant-guide-shop-name"), { target: { value: "Perfume Palace" } });
        pickLogo(png());
        await waitFor(() => expect(saveButton().disabled).toBe(false));
        fireEvent.click(saveButton());
        await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ["tenant", TENANT] }));
        // No second write: the identity save renames the shop's own row too.
        expect(updates).not.toHaveBeenCalled();
        expect(saves()).toEqual([{ name: "Perfume Palace", logo_url: LOGO }]);
        expect(invalidate).toHaveBeenCalledWith({ queryKey: ["tenant-store", TENANT] });
        expect(invalidate).toHaveBeenCalledWith({ queryKey: ["auth-store-name", TENANT] });
    });

    it("sends only the logo when the name is already the shop's everywhere", async () => {
        upload.mockResolvedValue(LOGO);
        const { invalidate } = renderShop({ businessName: "Perfume House" });
        pickLogo(png());
        await waitFor(() => expect(saveButton().disabled).toBe(false));
        fireEvent.click(saveButton());
        await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ["merchant-guide-shop", TENANT] }));
        expect(saves()).toEqual([{ logo_url: LOGO }]);
    });

    it("says so when the save is refused, and stays on the step", async () => {
        upload.mockResolvedValue(LOGO);
        fetchMock.mockResolvedValue(
            new Response(JSON.stringify({ success: false, error: "This action requires an administrator." }), { status: 403 }),
        );
        const onReturn = vi.fn();
        renderShop({ revisit: true, onReturn });
        pickLogo(png());
        await waitFor(() => expect(saveButton().disabled).toBe(false));
        fireEvent.click(saveButton());
        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(saveButton().disabled).toBe(false));
        expect(onReturn).not.toHaveBeenCalled();
        expect(toastError).toHaveBeenLastCalledWith("guide.shop.saveFailed");
    });

    it("says why when the shop has no store yet, or the name is too long", async () => {
        upload.mockResolvedValue(LOGO);
        renderShop({ revisit: true });
        pickLogo(png());
        await waitFor(() => expect(saveButton().disabled).toBe(false));
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ success: false, code: "no_store_config" }), { status: 409 }));
        fireEvent.click(saveButton());
        await waitFor(() => expect(toastError).toHaveBeenLastCalledWith("guide.shop.noStore"));
        await waitFor(() => expect(saveButton().disabled).toBe(false));
        fetchMock.mockResolvedValueOnce(
            new Response(JSON.stringify({ success: false, reason: "name_too_long", max: 120 }), { status: 422 }),
        );
        fireEvent.click(saveButton());
        await waitFor(() => expect(toastError).toHaveBeenLastCalledWith("guide.shop.nameTooLong"));
    });

    it("visited again, a logo still uploading holds Save instead of offering Next", async () => {
        let uploaded: (url: string) => void = () => {};
        upload.mockImplementation(() => new Promise<string>((resolve) => (uploaded = resolve)));
        const onReturn = vi.fn();
        renderShop({ revisit: true, onReturn, businessName: "Perfume House" });
        expect(saveButton().textContent).toBe("guide.next");
        pickLogo(png());
        expect(saveButton().textContent).toBe("guide.shop.save");
        expect(saveButton().disabled).toBe(true);
        fireEvent.click(saveButton());
        expect(onReturn).not.toHaveBeenCalled();
        // The upload starts once the logo was checked for size (shrinkLogo).
        await waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
        expect(saveButton().disabled).toBe(true);
        uploaded(LOGO);
        await waitFor(() => expect(saveButton().disabled).toBe(false));
        fireEvent.click(saveButton());
        await waitFor(() => expect(onReturn).toHaveBeenCalledTimes(1));
        expect(saves()).toEqual([{ logo_url: LOGO }]);
    });

    it("a store with no identity yet gets the sign-up name with the logo", async () => {
        upload.mockResolvedValue(LOGO);
        renderShop({ working: null });
        pickLogo(png());
        await waitFor(() => expect(saveButton().disabled).toBe(false));
        fireEvent.click(saveButton());
        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
        expect(saves()).toEqual([{ name: "lmi", logo_url: LOGO }]);
    });

    it("turns away a file that isn't a picture, without uploading it", () => {
        renderShop();
        pickLogo(new File(["x"], "notes.pdf", { type: "application/pdf" }));
        expect(screen.getByRole("alert").textContent).toBe("guide.shop.logoType");
        expect(upload).not.toHaveBeenCalled();
    });

    it("makes a logo over 2 MB smaller in the browser and uploads that, instead of turning it away", async () => {
        const big = new File([new Uint8Array(3 * 1024 * 1024)], "sign.png", { type: "image/png" });
        const smaller = new File(["x"], "sign.webp", { type: "image/webp" });
        shrink.mockResolvedValueOnce(smaller);
        upload.mockResolvedValue(LOGO);
        renderShop();
        pickLogo(big);
        await waitFor(() => expect(saveButton().disabled).toBe(false));
        expect(shrink).toHaveBeenCalledWith(big);
        expect(upload.mock.calls[0][1]).toBe(smaller);
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it("turns away a big file the browser can't open as a picture", async () => {
        shrink.mockRejectedValueOnce(new Error("the file is not a picture this browser can open"));
        renderShop();
        pickLogo(new File([new Uint8Array(3 * 1024 * 1024)], "broken.png", { type: "image/png" }));
        await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("guide.shop.logoType"));
        expect(upload).not.toHaveBeenCalled();
    });

    it("says the logo is too big only when even the smaller one is over 2 MB", async () => {
        shrink.mockResolvedValueOnce(new File([new Uint8Array(3 * 1024 * 1024)], "huge.png", { type: "image/png" }));
        renderShop();
        pickLogo(new File([new Uint8Array(3 * 1024 * 1024)], "huge.png", { type: "image/png" }));
        await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("guide.shop.logoSize"));
        expect(upload).not.toHaveBeenCalled();
    });

    it("says so when the upload fails, and keeps Save held", async () => {
        upload.mockRejectedValue(new Error("storage down"));
        renderShop();
        pickLogo(png());
        await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("guide.shop.logoFailed"));
        expect(saveButton().disabled).toBe(true);
    });
});

describe("GuideShopStep: no logo yet", () => {
    it("no logo: one of four made from the name is taken with a tap and saved", async () => {
        upload.mockResolvedValue(LOGO);
        renderShop();
        expect(screen.getByTestId("merchant-guide-name-logos").querySelectorAll("button")).toHaveLength(4);
        fireEvent.click(screen.getByTestId("merchant-guide-name-logo-ring"));
        await waitFor(() => expect(saveButton().disabled).toBe(false));
        expect(upload.mock.calls[0][1].name).toBe("ring-Perfume House.png");
        expect(screen.getByTestId("merchant-guide-name-logo-ring").getAttribute("aria-pressed")).toBe("true");
        fireEvent.click(saveButton());
        await waitFor(() => expect(saves()[0]).toMatchObject({ logo_url: LOGO }));
    });

    it("a logo made from the name follows the name, and Save waits for it", async () => {
        upload.mockResolvedValue(LOGO);
        renderShop();
        fireEvent.click(screen.getByTestId("merchant-guide-name-logo-name"));
        await waitFor(() => expect(saveButton().disabled).toBe(false));
        fireEvent.change(screen.getByTestId("merchant-guide-shop-name"), { target: { value: "Perfume Palace" } });
        expect(saveButton().disabled).toBe(true);
        await waitFor(() => expect(upload).toHaveBeenCalledTimes(2));
        expect(upload.mock.calls[1][1].name).toBe("name-Perfume Palace.png");
        await waitFor(() => expect(saveButton().disabled).toBe(false));
    });

    it("someone with their own logo is not offered one", async () => {
        upload.mockResolvedValue(LOGO);
        renderShop({ working: named(LOGO), done: true, revisit: true });
        expect(screen.queryByTestId("merchant-guide-name-logos")).toBeNull();
        cleanup();
        renderShop();
        pickLogo(png());
        expect(screen.queryByTestId("merchant-guide-name-logos")).toBeNull();
        await waitFor(() => expect(saveButton().disabled).toBe(false));
    });

    it("offers «Later», and it puts the logo off", () => {
        const onLater = vi.fn();
        renderShop({ onLater });
        fireEvent.click(screen.getByTestId("merchant-guide-later"));
        expect(onLater).toHaveBeenCalledTimes(1);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("keeps a changed name when the logo is put off", async () => {
        const onLater = vi.fn();
        renderShop({ onLater });
        fireEvent.change(screen.getByTestId("merchant-guide-shop-name"), { target: { value: "Perfume Palace" } });
        fireEvent.click(screen.getByTestId("merchant-guide-later"));
        await waitFor(() => expect(onLater).toHaveBeenCalledTimes(1));
        expect(saves()).toEqual([{ name: "Perfume Palace" }]);
    });

    it("comes back by itself as the last thing before opening", () => {
        renderShop({ logoLater: true });
        expect(caption()).toBe(GUIDE_LINES["shop.logoLast"].en);
        expect(screen.queryByTestId("merchant-guide-later")).toBeNull();
    });

    it("visited again with nothing changed, Next returns to where the merchant stopped", () => {
        const onReturn = vi.fn();
        renderShop({ revisit: true, logoLater: true, onReturn });
        expect(caption()).toBe(GUIDE_LINES["shop.card"].en);
        expect(screen.queryByTestId("merchant-guide-later")).toBeNull();
        fireEvent.click(saveButton());
        expect(onReturn).toHaveBeenCalledTimes(1);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("a finished step shows its logo and says so", () => {
        renderShop({ done: true, revisit: true, working: named(LOGO) });
        expect(screen.getByTestId("merchant-guide-step-done")).toBeTruthy();
        expect(screen.getByTestId("merchant-guide-shop-logo").querySelector("img")?.getAttribute("src")).toBe(LOGO);
    });
});
