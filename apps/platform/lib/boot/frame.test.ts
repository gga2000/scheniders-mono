import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { FRAME_WAIT_MS, readFrame } from "./frame";
import { appSettingsKey, billingLockKey, guideEventsKey, passwordReminderKey, planSwitchesKey, pushPrefKey, tenantKey, tenantMembersKey } from "@/lib/frame-reads";

const USER = "u-1";
const SHOP = "t-own";
const shopRow = { id: SHOP, slug: "own", status: "active", plan: "pro", is_demo: false };

interface Answer { data: unknown; error: { message: string } | null }

/** A client that answers each table or function from `answers` (null data by default) and records what was asked. */
function client(answers: Record<string, Answer | Promise<Answer>>) {
    const asked: { name: string; filters: Record<string, unknown> }[] = [];
    const query = (name: string, filters: Record<string, unknown>) => {
        asked.push({ name, filters });
        const chain: Record<string, unknown> = {};
        for (const op of ["select", "in"]) chain[op] = () => chain;
        chain.eq = (column: string, value: unknown) => {
            filters[column] = value;
            return chain;
        };
        const answer = () => Promise.resolve(answers[name] ?? { data: null, error: null });
        chain.maybeSingle = answer;
        chain.then = (ok: (a: Answer) => unknown, fail: (e: unknown) => unknown) => answer().then(ok, fail);
        return chain;
    };
    const fake = { from: (table: string) => query(table, {}), rpc: (name: string, args: Record<string, unknown>) => query(name, { ...args }) };
    return { asked, supabase: fake as unknown as SupabaseClient };
}

afterEach(() => vi.useRealTimers());

describe("the frame's first reads", () => {
    it("files each read under the key its hook uses", async () => {
        const qc = new QueryClient();
        const { supabase } = client({
            tenants: { data: shopRow, error: null },
            app_settings: { data: [{ key: "dispatch", value: { courier: "prime" } }], error: null },
            merchant_guide_events: { data: [], error: null },
        });
        await readFrame(qc, supabase, USER, SHOP);
        expect(qc.getQueryData(tenantKey(SHOP))).toEqual(shopRow);
        expect(qc.getQueryData(appSettingsKey(SHOP))).toMatchObject({ dispatch: { courier: "prime" } });
        expect(qc.getQueryData(guideEventsKey(SHOP, USER))).toEqual([]);
        expect(qc.getQueryData(passwordReminderKey(USER))).toBe(false);
        // No row means nothing was muted.
        expect(qc.getQueryData(pushPrefKey(USER, SHOP))).toBe(true);
    });

    it("names the shop, or the person, in every read but the password reminder (row security keeps that one)", async () => {
        const { asked, supabase } = client({ tenants: { data: shopRow, error: null } });
        await readFrame(new QueryClient(), supabase, USER, SHOP);
        expect(asked).toHaveLength(12);
        for (const { name, filters } of asked) {
            if (name === "password_reminders") continue;
            const values = Object.values(filters);
            expect(values.includes(SHOP) || filters.user_id === USER, name).toBe(true);
        }
    });

    it("leaves out a refused read and keeps the rest", async () => {
        const qc = new QueryClient();
        const { supabase } = client({ tenants: { data: shopRow, error: null }, billing_lock_status: { data: null, error: { message: "refused" } } });
        await readFrame(qc, supabase, USER, SHOP);
        expect(qc.getQueryData(billingLockKey(SHOP))).toBeUndefined();
        expect(qc.getQueryData(tenantMembersKey(SHOP))).toEqual([]);
        expect(qc.getQueryState(planSwitchesKey(SHOP, { plan: null, status: "active", is_demo: false }))).toBeUndefined();
    });

    it("does not hold the page for a slow read", async () => {
        vi.useFakeTimers();
        const qc = new QueryClient();
        const { supabase } = client({ tenants: { data: shopRow, error: null }, billing_lock_status: new Promise<Answer>(() => {}) });
        let done = false;
        void readFrame(qc, supabase, USER, SHOP).then(() => (done = true));
        await vi.advanceTimersByTimeAsync(FRAME_WAIT_MS - 1);
        expect(done).toBe(false);
        await vi.advanceTimersByTimeAsync(1);
        expect(done).toBe(true);
        expect(qc.getQueryData(tenantKey(SHOP))).toEqual(shopRow);
        expect(qc.getQueryData(billingLockKey(SHOP))).toBeUndefined();
    });
});
