import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

/** The look the store wears, as the server and the database both say it. */
const shop = vi.hoisted(() => ({ look: "beauty" }));

vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "t1", role: "admin" }) }));
vi.mock("@/lib/authed-fetch", async (original) => ({
    ...(await original<typeof import("@/lib/authed-fetch")>()),
    authedFetch: async (url: string, init?: RequestInit) => {
        if (url === "/api/store-looks/change") shop.look = JSON.parse(String(init?.body)).look;
        const status = { open: true, look: shop.look, waiting: null, back: null, unpublished: false };
        return Response.json({ success: true, data: { status, trades: ["perfume"], store_url: null } });
    },
}));
vi.mock("@/lib/supabase", () => {
    const row = async () => ({ data: { id: "t1", live: shop.look, draft: null }, error: null });
    return { supabase: { from: () => ({ select: () => ({ eq: () => ({ single: row }) }) }) } };
});

import { useStoreLooks } from "@/hooks/use-store-looks";
import { useChangeLook, useShopLooks } from "./use-store-looks";

/** This page's reads and the product page's, in the one app that holds both. */
function inOneApp() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    return renderHook(() => ({ page: useShopLooks().data, change: useChangeLook(), product: useStoreLooks() }), { wrapper }).result;
}

beforeEach(() => {
    shop.look = "beauty";
});
afterEach(cleanup);

describe("the looks page beside the product page, which also asks what the store wears", () => {
    it("gives each its own answer", async () => {
        const app = inOneApp();
        await waitFor(() => expect(app.current.page?.status.look).toBe("beauty"));
        await waitFor(() => expect(app.current.product).toEqual(["beauty"]));
        expect(app.current.page?.trades).toEqual(["perfume"]);
    });

    it("tells the product page of a change", async () => {
        const app = inOneApp();
        await waitFor(() => expect(app.current.product).toEqual(["beauty"]));
        await act(async () => {
            await app.current.change.mutateAsync({ look: "t2_enamel", how: "live" });
        });
        await waitFor(() => expect(app.current.product).toEqual(["t2_enamel"]));
        expect(app.current.page?.status.look).toBe("t2_enamel");
    });
});
