// @vitest-environment jsdom
// A read that failed says so, with a retry. It never shows the platform's
// default delivery fees, zeros, "nothing yet", or an empty recipe that saving
// would write over the real one.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement } from "react";
import { FLAT_DELIVERY_FEE_IQD } from "@scheniders/shared";
import { queriesOn, resetRecording, respond } from "@/lib/__fixtures__/recording-supabase";
import { formatIQD } from "@/lib/utils";

vi.mock("@/lib/supabase", async () =>
    (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());
vi.mock("@/components/auth/auth-provider", () => ({
    useAuth: () => ({ user: { id: "u1" }, profile: null, tenantId: "tenant-1", session: { access_token: "t" }, clientReady: true }),
}));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key, language: "ar" }), useTextDir: () => "rtl" }));
vi.mock("@/hooks/use-permission", () => ({ usePermission: () => ({ can: () => true }) }));
vi.mock("@/hooks/use-products-crud", () => ({ useProductsCrud: () => ({ products: [], pending: false, error: null }) }));
vi.mock("@/hooks/use-tenant", () => ({ useBusinessTypes: () => [], useTenant: () => ({ data: undefined }) }));
vi.mock("@/hooks/use-billing-lock", () => ({ useBillingLock: () => ({ data: undefined }) }));
vi.mock("@/hooks/use-settings-attention", () => ({ useSettingsAttention: () => [], useStoreSnapshot: () => ({ data: undefined }) }));
vi.mock("@/hooks/use-settings", () => ({
    readSetting: () => ({}),
    useSettings: () => ({ settings: {}, get: () => undefined, loaded: false }),
}));
vi.mock("@/hooks/use-reminder-settings", () => ({ useReminderSettings: () => ({ settings: null }) }));
vi.mock("@/hooks/use-auto-send", () => ({ useAutoSend: () => ({ isLoading: true }) }));
vi.mock("@/hooks/use-waseet-access", () => ({ useWaseetAccess: () => ({ data: undefined, isPending: true }) }));
vi.mock("@/hooks/use-play-app", () => ({ usePlayApp: () => false }));

import { CategoriesTabV2 } from "@/components/categories/v2/categories-tab-v2";
import { PrintShipTab } from "@/components/finances/hub/print/print-ship-tab";
import { AttributesTab } from "@/components/products/attributes-tab";
import { RecipeSection } from "@/components/products/editor/recipe-section";
import { DeliveryFeesSummary } from "@/components/settings/delivery-fees-summary";
import { SettingsOverview } from "@/components/settings/settings-overview";

const FAILED = "common.loadFailedTitle";
/** Tables whose reads fail until a test takes them out. */
const down = new Set<string>();

function show(ui: ReactElement) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
    resetRecording();
    down.clear();
    respond((q) => (down.has(q.target) ? { data: null, error: { code: "57014", message: "statement timeout" } } : { data: [], error: null }));
});
afterEach(cleanup);

describe("a failed read", () => {
    it("shows no delivery fees at all, and the shop's own once it is read again", async () => {
        down.add("tenants");
        const { container } = show(<DeliveryFeesSummary />);
        await screen.findByText(FAILED);
        expect(container.textContent).not.toContain(formatIQD(FLAT_DELIVERY_FEE_IQD));

        respond(() => ({ data: { shipping: { default_rate: { fee_iqd: 7_000 } } }, error: null }));
        fireEvent.click(screen.getByText("dashboard.retry"));
        await waitFor(() => expect(container.textContent).toContain(formatIQD(7_000)));
        expect(screen.queryByText(FAILED)).toBeNull();
    });

    it("says so on the settings overview's fees row", async () => {
        down.add("tenants");
        show(<SettingsOverview />);
        await screen.findByText(FAILED);
        expect(screen.queryByText("settings.overview.fees.same")).toBeNull();
    });

    it("shows no zeros on the print and ship tab", async () => {
        down.add("orders");
        show(<PrintShipTab />);
        await screen.findByText(FAILED);
        expect(screen.queryByText("finadv.print.queue")).toBeNull();
    });

    it("does not say the shop has no categories", async () => {
        down.add("categories");
        show(<CategoriesTabV2 />);
        await screen.findByText(FAILED);
        expect(screen.queryByText("categories.empty.none")).toBeNull();
    });

    it("does not say the shop has no attributes, nor offer to add a set it may have", async () => {
        down.add("product_attribute_defs");
        show(<AttributesTab />);
        await screen.findByText(FAILED);
        expect(screen.queryByText("attributes.emptyTitle")).toBeNull();
        expect(screen.queryByTestId("attribute-templates")).toBeNull();
    });

    it("lets nobody add to or save a recipe that did not load", async () => {
        down.add("bom_items");
        show(<RecipeSection productId="p-1" />);
        await screen.findByText(FAILED);
        for (const label of ["recipe.addFirst", "recipe.addSupply", "recipe.save"]) expect(screen.queryByText(label)).toBeNull();
        expect(queriesOn("save_recipe")).toEqual([]);

        down.clear();
        fireEvent.click(screen.getByText("dashboard.retry"));
        await screen.findByText("recipe.addFirst");
    });
});
