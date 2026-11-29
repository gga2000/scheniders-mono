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
vi.mock("@/lib/tenant-asset-upload", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/tenant-asset-upload")>()),
    uploadTenantAsset: upload,
}));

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
const named = (logo?: string) =>
    ({ brand_kit: { identity: { name: "Perfume House", ...(logo ? { logo_url: logo } : {}) } } }) as unknown as StoreConfigV2;

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
    upload.mockReset();
    updates.mockReset();
    updates.mockReturnValue({ error: null });
    fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    URL.createObjectURL = vi.fn(() => "blob:preview");
    URL.revokeObjectURL = vi.fn();
    // The caption starts reading 300 ms in; jsdom has no matchMedia, and reduced motion shows it whole.
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: true, media: query }) as MediaQueryList);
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
                businessName="lmi"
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
/** The body of each patch the card sent. */
const patches = (): { tenant_id: string; is_draft: boolean; path: string[]; value: unknown }[] =>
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

    it("holds Save until a logo is in, then saves both into the store draft", async () => {
        upload.mockResolvedValue(LOGO);
        const { invalidate } = renderShop();
        expect(saveButton().disabled).toBe(true);
        fireEvent.change(screen.getByTestId("merchant-guide-shop-name"), { target: { value: "  Perfume   Palace " } });
        pickLogo(png());
        await waitFor(() => expect(saveButton().disabled).toBe(false));
        expect(upload).toHaveBeenCalledWith(TENANT, expect.any(File), "brand-identity-logo");
        fireEvent.click(saveButton());
        await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ["merchant-guide-shop", TENANT] }));
        expect(patches()).toEqual([
            { tenant_id: TENANT, is_draft: true, path: ["brand_kit", "identity", "name"], value: "Perfume Palace" },
            { tenant_id: TENANT, is_draft: true, path: ["brand_kit", "identity", "logo_url"], value: LOGO },
        ]);
        expect(fetchMock.mock.calls[0][0]).toBe("/api/store-config-v2/patch");
    });

    it("renames the shop itself too, and reads every place that shows its name again", async () => {
        upload.mockResolvedValue(LOGO);
        const { invalidate } = renderShop();
        fireEvent.change(screen.getByTestId("merchant-guide-shop-name"), { target: { value: "Perfume Palace" } });
        pickLogo(png());
        await waitFor(() => expect(saveButton().disabled).toBe(false));
        fireEvent.click(saveButton());
        await waitFor(() => expect(updates).toHaveBeenCalledTimes(1));
        expect(updates).toHaveBeenCalledWith("tenants", { business_name: "Perfume Palace" }, TENANT);
        await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ["tenant", TENANT] }));
        expect(invalidate).toHaveBeenCalledWith({ queryKey: ["tenant-store", TENANT] });
        expect(invalidate).toHaveBeenCalledWith({ queryKey: ["auth-store-name", TENANT] });
    });

    it("leaves the shop's name alone when it already is what the card says", async () => {
        upload.mockResolvedValue(LOGO);
        const { invalidate } = renderShop({ working: null });
        pickLogo(png());
        await waitFor(() => expect(saveButton().disabled).toBe(false));
        fireEvent.click(saveButton());
        await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ["merchant-guide-shop", TENANT] }));
        expect(updates).not.toHaveBeenCalled();
        expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ["tenant", TENANT] });
    });

    it("says so when the shop's name wasn't saved", async () => {
        upload.mockResolvedValue(LOGO);
        updates.mockReturnValue({ error: { message: "only a tenant admin can change business settings" } });
        const onReturn = vi.fn();
        renderShop({ revisit: true, onReturn });
        pickLogo(png());
        // On a visit back the button is an open «Next» until the logo lands, so wait for «Save» itself.
        await waitFor(() => expect(saveButton().textContent).toBe("guide.shop.save"));
        expect(saveButton().disabled).toBe(false);
        fireEvent.click(saveButton());
        await waitFor(() => expect(updates).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(saveButton().disabled).toBe(false));
        expect(onReturn).not.toHaveBeenCalled();
    });

    it("a store with no identity yet gets it whole", async () => {
        upload.mockResolvedValue(LOGO);
        renderShop({ working: null });
        pickLogo(png());
        await waitFor(() => expect(saveButton().disabled).toBe(false));
        fireEvent.click(saveButton());
        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
        expect(patches()[0]).toMatchObject({ path: ["brand_kit", "identity"], value: { name: "lmi", logo_url: LOGO } });
    });

    it("turns away a file that isn't a picture, without uploading it", () => {
        renderShop();
        pickLogo(new File(["x"], "notes.pdf", { type: "application/pdf" }));
        expect(screen.getByRole("alert").textContent).toBe("guide.shop.logoType");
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
        expect(patches()).toEqual([{ tenant_id: TENANT, is_draft: true, path: ["brand_kit", "identity", "name"], value: "Perfume Palace" }]);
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
