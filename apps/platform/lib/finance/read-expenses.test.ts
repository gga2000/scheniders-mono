import { beforeEach, expect, it, vi } from "vitest";
import { apiPage, hasEq, recorded, resetRecording, respond } from "@/lib/__fixtures__/recording-supabase";

vi.mock("@/lib/supabase", async () => (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());

import { readExpenses } from "./read-expenses";

beforeEach(resetRecording);

it("reads one shop's expenses, every row of them", async () => {
    const rows = Array.from({ length: 1200 }, (_, i) => ({ id: `e${i}`, amount: 1000 }));
    respond((q) => ({ data: apiPage(q, rows), error: null }));

    const read = await readExpenses("shop-1", { startDate: "2026-11-01", endDate: "2026-11-30" });
    expect(read).toHaveLength(1200);
    expect(recorded).toHaveLength(2);
    expect(recorded.every((q) => hasEq(q, "tenant_id", "shop-1"))).toBe(true);
});

it("fails when the read fails, so a total is never made of part of the rows", async () => {
    respond(() => ({ data: null, error: { message: "offline" } }));
    await expect(readExpenses("shop-1", {})).rejects.toEqual({ message: "offline" });
});
