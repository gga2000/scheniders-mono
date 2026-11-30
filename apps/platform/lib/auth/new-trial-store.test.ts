import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ row: null as Record<string, unknown> | null, error: null as { message: string } | null, filters: [] as string[] }));
vi.mock("@/lib/supabase-server", () => ({
    createSupabaseServiceClient: () => ({
        from: (table: string) => ({
            select: () => ({
                eq: (column: string, value: string) => {
                    db.filters.push(`${table}.${column}=${value}`);
                    return { maybeSingle: async () => ({ data: db.row, error: db.error }) };
                },
            }),
        }),
    }),
}));

import { readNewTrialStore } from "./new-trial-store";

const NOW = Date.parse("2026-11-29T12:00:00Z");

beforeEach(() => {
    db.row = null;
    db.error = null;
    db.filters = [];
});

describe("readNewTrialStore", () => {
    it("is new for a store on trial that opened less than a day ago, read by its own id", async () => {
        db.row = { status: "trial", created_at: "2026-11-29T00:00:01Z" };
        expect(await readNewTrialStore("t1", NOW)).toEqual({ ok: true, newTrial: true });
        expect(db.filters).toEqual(["tenants.id=t1"]);
    });

    it("is not new a day after opening, off trial, or for a store not found", async () => {
        db.row = { status: "trial", created_at: "2026-11-28T12:00:00Z" };
        expect(await readNewTrialStore("t1", NOW)).toEqual({ ok: true, newTrial: false });
        db.row = { status: "active", created_at: "2026-11-29T11:00:00Z" };
        expect(await readNewTrialStore("t1", NOW)).toEqual({ ok: true, newTrial: false });
        db.row = null;
        expect(await readNewTrialStore("t1", NOW)).toEqual({ ok: true, newTrial: false });
    });

    it("reports a failed read, so the meter refuses rather than guessing", async () => {
        db.error = { message: "timeout" };
        expect(await readNewTrialStore("t1", NOW)).toEqual({ ok: false, error: "timeout" });
    });
});
