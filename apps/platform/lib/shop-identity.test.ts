import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";

const fetchState = vi.hoisted(() => ({
    calls: [] as { input: string; init: RequestInit }[],
    reply: { status: 200, body: null as unknown },
}));

vi.mock("@/lib/authed-fetch", () => ({
    authedFetch: async (input: string, init: RequestInit) => {
        fetchState.calls.push({ input, init });
        return new Response(JSON.stringify(fetchState.reply.body), { status: fetchState.reply.status });
    },
}));

import { saveShopIdentity, ShopIdentitySaveError } from "./shop-identity";

function invalidatedKeys(client: QueryClient): unknown[][] {
    const spy = vi.mocked(client.invalidateQueries);
    return spy.mock.calls.map(([filters]) => (filters as { queryKey: unknown[] }).queryKey);
}

let client: QueryClient;
beforeEach(() => {
    fetchState.calls = [];
    fetchState.reply = {
        status: 200,
        body: { success: true, data: { name: "بيت الحقائب", set_logo: true, logo_url: "https://cdn.example/bags.png", live: true, draft: false } },
    };
    client = new QueryClient();
    vi.spyOn(client, "invalidateQueries").mockResolvedValue(undefined);
});

describe("saveShopIdentity", () => {
    it("sends only the fields that change, to the one identity save", async () => {
        await saveShopIdentity(client, "tenant-a", { name: "بيت الحقائب", logoUrl: "https://cdn.example/bags.png" });
        expect(fetchState.calls).toHaveLength(1);
        expect(fetchState.calls[0].input).toBe("/api/tenant/identity");
        expect(fetchState.calls[0].init.method).toBe("PATCH");
        expect(JSON.parse(String(fetchState.calls[0].init.body))).toEqual({ name: "بيت الحقائب", logo_url: "https://cdn.example/bags.png" });

        await saveShopIdentity(client, "tenant-a", { logoUrl: null });
        expect(JSON.parse(String(fetchState.calls[1].init.body))).toEqual({ logo_url: null });
    });

    it("answers what was saved and refreshes every screen that shows it", async () => {
        const saved = await saveShopIdentity(client, "tenant-a", { name: "بيت الحقائب", logoUrl: "https://cdn.example/bags.png" });
        expect(saved).toEqual({ name: "بيت الحقائب", logoUrl: "https://cdn.example/bags.png", live: true, draft: false });
        expect(invalidatedKeys(client)).toEqual([
            ["tenant", "tenant-a"],
            ["tenant-store", "tenant-a"],
            ["chat", "tenant-brand", "tenant-a"],
            ["auth-store-name", "tenant-a"],
            ["till", "store", "tenant-a"],
        ]);
    });

    it("leaves the name-only screens alone when only the logo changed", async () => {
        fetchState.reply.body = { success: true, data: { name: null, set_logo: true, logo_url: null, live: true, draft: true } };
        const saved = await saveShopIdentity(client, "tenant-a", { logoUrl: null });
        expect(saved).toEqual({ logoUrl: null, live: true, draft: true });
        expect(invalidatedKeys(client)).not.toContainEqual(["auth-store-name", "tenant-a"]);
    });

    it("throws the reason the server refused, and refreshes nothing", async () => {
        const cases: [number, unknown, string][] = [
            [409, { success: false, code: "no_store_config" }, "no_store_config"],
            [422, { success: false, reason: "name" }, "invalid"],
            [402, { success: false, code: "billing_locked" }, "locked"],
            [423, { code: "TENANT_PAUSED" }, "paused"],
            [403, { success: false, error: "This action requires an administrator." }, "forbidden"],
            [500, { success: false, error: "Save failed" }, "failed"],
            [200, { success: true, data: { saved: true } }, "failed"],
        ];
        for (const [status, body, reason] of cases) {
            fetchState.reply = { status, body };
            const error = await saveShopIdentity(client, "tenant-a", { name: "Bags" }).catch((e: unknown) => e);
            expect(error).toBeInstanceOf(ShopIdentitySaveError);
            expect((error as ShopIdentitySaveError).reason, `${status} ${JSON.stringify(body)}`).toBe(reason);
        }
        expect(client.invalidateQueries).not.toHaveBeenCalled();
    });
});
