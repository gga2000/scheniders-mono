// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { onDraftFieldsSaved, type SavedDraftField } from "@/lib/store-draft";
import { ShopIdentitySaveError } from "@/lib/shop-identity";

vi.mock("@/lib/supabase", async () =>
    (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());

import { saveShopDetails } from "./use-merchant-guide-data";

// New-merchant test, 29 Nov: an open store editor takes in the name and logo
// the guide card saved only when it is told about them. The card saves both
// through the shop's one identity save (PATCH /api/tenant/identity), and the
// editor is told what that save wrote, as the server wrote it.

const LOGO = "https://cdn.example/l.png";

afterEach(() => vi.unstubAllGlobals());

function reply(status: number, body: unknown): Response {
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

async function heardDuring(run: () => Promise<void>): Promise<{ heard: SavedDraftField[]; error: unknown }> {
    const heard: SavedDraftField[] = [];
    const stop = onDraftFieldsSaved("t1", (fields) => heard.push(...fields));
    const error = await run().then(
        () => null,
        (e: unknown) => e,
    );
    // Channel messages arrive as their own tasks.
    await new Promise((r) => setTimeout(r, 50));
    stop();
    return { heard, error };
}

function client(): QueryClient {
    const queryClient = new QueryClient();
    vi.spyOn(queryClient, "invalidateQueries").mockResolvedValue(undefined);
    return queryClient;
}

describe("saveShopDetails tells an open editor what the identity save wrote", () => {
    it("the name and the logo, once the one save answers", async () => {
        const fetchMock = vi.fn().mockResolvedValue(
            reply(200, { success: true, data: { name: "بيت الحقائب", set_logo: true, logo_url: LOGO, live: true, draft: true } }),
        );
        vi.stubGlobal("fetch", fetchMock);
        const { heard, error } = await heardDuring(() =>
            saveShopDetails(client(), "t1", { name: "بيت الحقائب", logoUrl: LOGO }),
        );
        expect(error).toBeNull();
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(fetchMock.mock.calls[0][0]).toBe("/api/tenant/identity");
        expect(heard).toEqual([
            { path: ["brand_kit", "identity", "name"], value: "بيت الحقائب" },
            { path: ["brand_kit", "identity", "logo_url"], value: LOGO },
        ]);
    });

    it("the name as the server saved it, spaces squeezed", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn().mockResolvedValue(
                reply(200, { success: true, data: { name: "بيت الحقائب", set_logo: false, logo_url: null, live: true, draft: false } }),
            ),
        );
        const { heard } = await heardDuring(() => saveShopDetails(client(), "t1", { businessName: "  بيت   الحقائب " }));
        // No draft on this shop: an editor open on it still holds the old live copy.
        expect(heard).toEqual([{ path: ["brand_kit", "identity", "name"], value: "بيت الحقائب" }]);
    });

    it("nothing when the save is refused, so the editor keeps what it has", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply(409, { success: false, code: "no_store_config" })));
        const { heard, error } = await heardDuring(() => saveShopDetails(client(), "t1", { name: "بيت الحقائب", logoUrl: LOGO }));
        expect(error).toBeInstanceOf(ShopIdentitySaveError);
        expect((error as ShopIdentitySaveError).reason).toBe("no_store_config");
        expect(heard).toEqual([]);
    });
});
