/// <reference types="vitest/globals" />
// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LanguageProvider } from "@/components/providers/language-provider";

const TENANT = "b5c4f2d4-834f-4af4-822d-9b9826a8f45a";

vi.mock("@/lib/supabase", async () =>
    (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: TENANT }) }));
vi.mock("@/hooks/use-toast", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }));

import { recorded, respond, resetRecording } from "@/lib/__fixtures__/recording-supabase";
import { toast } from "@/hooks/use-toast";
import { ShopIdentitySaveError } from "@/lib/shop-identity";
import { BusinessSettings, identityAfterSave, identityRefusalText, shopIdentityEdits, shownShopIdentity, storeColors } from "./business-settings";

afterEach(() => {
    cleanup();
    resetRecording();
    vi.unstubAllGlobals();
    vi.mocked(toast.success).mockClear();
});

/** Shop #100167 as it is live: the sign-up name and no logo on the tenant row, the guide's name and logo on the store. */
const DRIFTED = {
    id: TENANT, business_name: "lm", contact_email: null, contact_phone: null, city: null, address: null,
    branding: { logo_url: null },
    store_config: null,
    store_config_v2: { brand_kit: { identity: { name: "بيت الحقائب", logo_url: "https://cdn.example/bags.png" } } },
    // A name the merchant typed in the store editor and has not published.
    store_config_v2_draft: { brand_kit: { identity: { name: "بيت الحقائب الجديد", logo_url: "https://cdn.example/bags.png" } } },
};

function renderSettings(): void {
    respond((q) => (q.target === "tenants" ? { data: DRIFTED, error: null } : { data: null, error: null }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
        <QueryClientProvider client={client}>
            <LanguageProvider>
                <BusinessSettings />
            </LanguageProvider>
        </QueryClientProvider>,
    );
}

/** The identity saves the screen sent: the body of each PATCH /api/tenant/identity. */
function identitySaves(fetchMock: ReturnType<typeof vi.fn>): unknown[] {
    return fetchMock.mock.calls
        .filter(([input]) => input === "/api/tenant/identity")
        .map(([, init]) => JSON.parse(String((init as RequestInit).body)));
}

describe("BusinessSettings", () => {
    it("opens with the shop's own details even when the short tenant row is already cached (audit R3 UI-1)", async () => {
        respond((q) => (q.target === "tenants"
            ? {
                data: {
                    id: TENANT, business_name: "Scheniders Iraq", contact_email: "shop@example.com",
                    contact_phone: "07700000000", city: "Baghdad", address: null, plan: "internal", status: "active",
                    branding: { primary_color: "#111111", secondary_color: "#222222", logo_url: null },
                    store_config: { hero: {}, contact: {} },
                },
                error: null,
            }
            : { data: null, error: null }));
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        // What useTenant() (mounted by the layout) has already cached by the time Settings opens.
        client.setQueryData(["tenant", TENANT], { id: TENANT, status: "active", trial_ends_at: null, plan: "internal", restrictions: null, display_id: 100012 });

        render(
            <QueryClientProvider client={client}>
                <LanguageProvider>
                    <BusinessSettings />
                </LanguageProvider>
            </QueryClientProvider>,
        );

        expect(await screen.findByDisplayValue("Scheniders Iraq")).toBeTruthy();
        expect(screen.getByDisplayValue("shop@example.com")).toBeTruthy();
        // The colours show read-only (they are edited in the store editor).
        expect(screen.getByText("#111111")).toBeTruthy();
    });

    it("opens with the name and logo the live store shows, not the sign-up name (shop #100167)", async () => {
        respond((q) => (q.target === "tenants"
            ? {
                data: {
                    id: TENANT, business_name: "lm", contact_email: null, contact_phone: null, city: null, address: null,
                    branding: { logo_url: null },
                    store_config: null,
                    store_config_v2: { brand_kit: { identity: { name: "بيت الحقائب", logo_url: "https://cdn.example/bags.png" } } },
                },
                error: null,
            }
            : { data: null, error: null }));
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        render(
            <QueryClientProvider client={client}>
                <LanguageProvider>
                    <BusinessSettings />
                </LanguageProvider>
            </QueryClientProvider>,
        );
        expect(await screen.findByDisplayValue("بيت الحقائب")).toBeTruthy();
        expect(screen.queryByDisplayValue("lm")).toBeNull();
    });

    it("saves an address change without sending the name or logo it did not touch", async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal("fetch", fetchMock);
        renderSettings();
        fireEvent.change(await screen.findByDisplayValue("بيت الحقائب"), { target: { value: "بيت الحقائب" } });
        fireEvent.change(document.getElementById("biz-address") as HTMLInputElement, { target: { value: "الكرادة" } });
        fireEvent.click(screen.getByRole("button", { name: /احفظ التغييرات/ }));
        await waitFor(() => expect(toast.success).toHaveBeenCalled());
        // The tenant row's other details were saved…
        expect(recorded.some((q) => q.target === "tenants" && q.ops.some((o) => o.op === "update"))).toBe(true);
        // …and the identity save was never called, so the unpublished name in the editor's draft stays.
        expect(identitySaves(fetchMock)).toEqual([]);
    });

    it("sends only the name when only the name was changed, and not again on the next save", async () => {
        // The route answers with what it saved: the name it was sent.
        const fetchMock = vi.fn(async (_input: string, init: RequestInit) => {
            const sent = JSON.parse(String(init.body)) as { name?: string };
            const data = { name: sent.name ?? null, set_logo: false, logo_url: null, live: true, draft: true };
            return new Response(JSON.stringify({ success: true, data }), { status: 200 });
        });
        vi.stubGlobal("fetch", fetchMock);
        renderSettings();
        fireEvent.change(await screen.findByDisplayValue("بيت الحقائب"), { target: { value: "  بيت   الحقائب ل.م " } });
        const save = screen.getByRole("button", { name: /احفظ التغييرات/ });
        fireEvent.click(save);
        await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
        expect(identitySaves(fetchMock)).toEqual([{ name: "بيت الحقائب ل.م" }]);
        // Saved: the next save, with nothing else changed, sends it no more.
        fireEvent.click(save);
        await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(2));
        expect(identitySaves(fetchMock)).toEqual([{ name: "بيت الحقائب ل.م" }]);
    });
});

describe("shopIdentityEdits", () => {
    const tenant = {
        business_name: "lm",
        branding: { logo_url: null },
        store_config_v2: { brand_kit: { identity: { name: "بيت الحقائب", logo_url: "https://cdn.example/bags.png" } } },
    };
    const shown = shownShopIdentity(tenant);

    it("shows the live identity first, the tenant row after", () => {
        expect(shown).toEqual({ name: "بيت الحقائب", logoUrl: "https://cdn.example/bags.png" });
        expect(shownShopIdentity({ ...tenant, store_config_v2: null })).toEqual({ name: "lm", logoUrl: null });
    });

    it("sends nothing the merchant did not change, even where the tenant row still differs", () => {
        // The row still holds the sign-up name and no logo; the form shows the live store's.
        expect(shopIdentityEdits(shown, { name: "بيت الحقائب", logoUrl: "https://cdn.example/bags.png" })).toEqual({});
        expect(shopIdentityEdits(shown, { name: " بيت  الحقائب ", logoUrl: "https://cdn.example/bags.png" })).toEqual({});
    });

    it("an account logo the live store never had is not sent either (review, 29 Nov)", () => {
        // Live identity without a logo, the account logo Y shown: saving the address must not push Y into the draft.
        const accountLogo = shownShopIdentity({
            business_name: "Bags",
            branding: { logo_url: "https://cdn.example/account.png" },
            store_config_v2: { brand_kit: { identity: { name: "Bags" } } },
        });
        expect(accountLogo.logoUrl).toBe("https://cdn.example/account.png");
        expect(shopIdentityEdits(accountLogo, { name: "Bags", logoUrl: "https://cdn.example/account.png" })).toEqual({});
    });

    it("sends each field the merchant changed, and only that one", () => {
        expect(shopIdentityEdits(shown, { name: "Bags", logoUrl: "https://cdn.example/bags.png" })).toEqual({ name: "Bags" });
        expect(shopIdentityEdits(shown, { name: "بيت الحقائب", logoUrl: null })).toEqual({ logoUrl: null });
        expect(shopIdentityEdits(shown, { name: "بيت الحقائب", logoUrl: "https://cdn.example/new.png" })).toEqual({
            logoUrl: "https://cdn.example/new.png",
        });
        expect(shopIdentityEdits(shown, { name: "  Bags   House ", logoUrl: null })).toEqual({ name: "Bags House", logoUrl: null });
    });

    it("never sends an empty name", () => {
        expect(shopIdentityEdits(shown, { name: "   ", logoUrl: "https://cdn.example/bags.png" })).toEqual({});
    });

    it("after a save, compares with what the server saved", () => {
        const after = identityAfterSave(shown, { name: "Bags House", live: true, draft: false });
        expect(after).toEqual({ name: "Bags House", logoUrl: "https://cdn.example/bags.png" });
        expect(shopIdentityEdits(after, { name: "  Bags House", logoUrl: "https://cdn.example/bags.png" })).toEqual({});
        // Changing it back to the first name is a change again.
        expect(shopIdentityEdits(after, { name: "بيت الحقائب", logoUrl: "https://cdn.example/bags.png" })).toEqual({ name: "بيت الحقائب" });
        expect(identityAfterSave(after, { logoUrl: null, live: true, draft: true })).toEqual({ name: "Bags House", logoUrl: null });
    });
});

describe("identityRefusalText", () => {
    const t = (key: string, vars?: Record<string, string | number>) => (vars ? `${key} ${JSON.stringify(vars)}` : key);

    it("says why the name and logo were not saved, after the rest was", () => {
        expect(identityRefusalText(new ShopIdentitySaveError("no_store_config", 409), t)).toBe("settings.biz.identityNoStore");
        expect(identityRefusalText(new ShopIdentitySaveError("name_too_long", 422), t)).toBe('settings.biz.identityNameTooLong {"max":120}');
        expect(identityRefusalText(new ShopIdentitySaveError("failed", 500), t)).toBe("settings.biz.identityFailed");
    });
});

describe("storeColors", () => {
    it("shows the store editor's colours first, else the old branding pair", () => {
        expect(storeColors({
            store_config_v2: { brand_kit: { colors: { primary: "#000000", secondary: "#ffffff", accent: "#ff0000" } } },
            branding: { logo_url: null, primary_color: "#111111", secondary_color: "#222222" },
        })).toEqual(["#000000", "#ffffff", "#ff0000"]);
        expect(storeColors({
            store_config_v2: null,
            branding: { logo_url: null, primary_color: "#111111", secondary_color: "#222222" },
        })).toEqual(["#111111", "#222222"]);
        expect(storeColors({ store_config_v2: null, branding: null })).toEqual([]);
    });
});
