// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import type { StoreConfigV2 } from "@scheniders/shared";
import { onDraftFieldsSaved, type SavedDraftField } from "@/lib/store-draft";

vi.mock("@/lib/supabase", async () =>
    (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());

import { saveShopDetails } from "./use-merchant-guide-data";

// New-merchant test, 29 Nov: an open store editor takes in the name and logo
// the guide card saved only when it is told about them, field by field.

const working = { brand_kit: { identity: { name: "lm" } } } as unknown as StoreConfigV2;

afterEach(() => vi.unstubAllGlobals());

async function heardDuring(run: () => Promise<void>): Promise<SavedDraftField[]> {
    const heard: SavedDraftField[] = [];
    const stop = onDraftFieldsSaved("t1", (fields) => heard.push(...fields));
    await run().catch(() => undefined);
    // Channel messages arrive as their own tasks.
    await new Promise((r) => setTimeout(r, 50));
    stop();
    return heard;
}

describe("saveShopDetails tells an open editor what reached the draft", () => {
    it("each saved field", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200 }));
        const heard = await heardDuring(() => saveShopDetails("t1", working, { name: "بيت الحقائب", logoUrl: "https://cdn.example/l.png" }));
        expect(heard).toEqual([
            { path: ["brand_kit", "identity", "name"], value: "بيت الحقائب" },
            { path: ["brand_kit", "identity", "logo_url"], value: "https://cdn.example/l.png" },
        ]);
    });

    it("the name that was saved, when the logo after it fails", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn().mockResolvedValueOnce({ ok: true, status: 200 }).mockResolvedValueOnce({ ok: false, status: 502 }),
        );
        const heard = await heardDuring(() => saveShopDetails("t1", working, { name: "بيت الحقائب", logoUrl: "https://cdn.example/l.png" }));
        expect(heard).toEqual([{ path: ["brand_kit", "identity", "name"], value: "بيت الحقائب" }]);
    });
});
