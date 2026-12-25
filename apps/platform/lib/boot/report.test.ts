// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

const H = vi.hoisted(() => ({
    reported: [] as unknown[],
    reads: [] as { tenantId: string; from: string; to: string }[],
    profile: {} as Record<string, unknown>,
    role: "admin" as string | null,
}));
vi.mock("@/lib/report-error", () => ({ reportError: (err: unknown) => H.reported.push(err) }));
vi.mock("@/lib/session-context", () => ({ readProfileRow: async () => H.profile, readTenantAccess: async () => ({ role: H.role }) }));
vi.mock("@/lib/analytics/report-orders-read", async (original) => ({
    ...(await original<typeof import("@/lib/analytics/report-orders-read")>()),
    readReportOrders: async (_client: unknown, tenantId: string, range: { from: Date; to: Date }) => {
        H.reads.push({ tenantId, from: range.from.toISOString(), to: range.to.toISOString() });
        return [];
    },
}));

import { openingReportPreset, reportPresetDays, reportRangeOf } from "@/lib/analytics/report-days";
import { reportOrdersSpan } from "@/lib/analytics/report-orders-read";
import { BOOT_REPORT_GLOBAL } from "./report";
import { readBootReport } from "./report-read";
import { BOOT_REPORT_MAX_AGE_MS, takeBootReport } from "./report-take";
import { BOOT_SCRIPT } from "./script";

const NOW = Date.parse("2026-12-24T22:30:00Z"); // 25 December in Baghdad

function clientWith(historyOpen: boolean | null) {
    const data = { plan: "starter", switches: { "analytics.history": historyOpen }, needs: {}, trying: [] };
    return { rpc: async () => (historyOpen === null ? { data: null, error: { message: "timeout" } } : { data, error: null }) } as unknown as SupabaseClient;
}

/** What the page asks for on that plan, at the same moment. */
const pageSpan = (historyOpen: boolean) => reportOrdersSpan(reportRangeOf(reportPresetDays(openingReportPreset(historyOpen), "en", NOW)));

beforeEach(() => {
    H.reported.length = 0;
    H.reads.length = 0;
    H.profile = { kind: "row", profile: { current_tenant_id: "t-1", role: "employee" } };
    H.role = "admin";
});
afterEach(() => {
    delete window[BOOT_REPORT_GLOBAL];
});

describe("reading the report's orders", () => {
    it("reads the open shop's orders for the period the page opens on", async () => {
        const report = await readBootReport(clientWith(true), "u-1", null, NOW);
        expect(report).toMatchObject({ userId: "u-1", tenantId: "t-1", ...pageSpan(true) });
        expect(H.reads).toEqual([{ tenantId: "t-1", from: "2026-11-25T21:00:00.000Z", to: "2026-12-25T20:59:59.999Z" }]);
    });

    it("reads seven days for a shop without older history", async () => {
        const report = await readBootReport(clientWith(false), "u-1", null, NOW);
        expect(report).toMatchObject(pageSpan(false));
        expect(H.reads[0].from).toBe("2026-12-18T21:00:00.000Z");
    });

    it("reads the period picked last, unless the plan does not open it", async () => {
        await readBootReport(clientWith(true), "u-1", { preset: "mtd", compareMode: "none" }, NOW);
        expect(H.reads[0].from).toBe("2026-11-30T21:00:00.000Z");
        expect(await readBootReport(clientWith(false), "u-1", { preset: "mtd", compareMode: "none" }, NOW)).toMatchObject(pageSpan(false));
    });

    it("sends nothing to someone who may not open Reports, or has no shop", async () => {
        for (const role of ["employee", "viewer", null]) {
            H.role = role;
            expect(await readBootReport(clientWith(true), "u-1", null, NOW)).toBeNull();
        }
        H.role = "admin";
        H.profile = { kind: "row", profile: { current_tenant_id: null, role: "admin" } };
        expect(await readBootReport(clientWith(true), "u-1", null, NOW)).toBeNull();
        expect(H.reads).toEqual([]);
    });

    it("fails when a read it depends on fails", async () => {
        await expect(readBootReport(clientWith(null), "u-1", null, NOW)).rejects.toMatchObject({ message: "timeout" });
        H.profile = { kind: "failed", message: "timeout" };
        await expect(readBootReport(clientWith(true), "u-1", null, NOW)).rejects.toThrow("profile read failed");
    });
});

describe("taking them", () => {
    const want = { userId: "u-1", tenantId: "t-1", from: "a", to: "b" };
    const row = {
        created_at: "2026-12-24T08:00:00Z", scheduled_date: null, status: "new", delivered_at: null, contact_count: 0, city: null,
        governorate_code: null, validated_governorate_code: null, rejection_reason: null, phone: null, needs_attention: null,
        attention_reasons: null, source: null, is_return: null, refund_status: null, is_replacement: null, order_id: null, notes: null,
        price: 1000, ad_channel: null,
    };
    const answer = (body: unknown, status = 200, at = Date.now()) => {
        window[BOOT_REPORT_GLOBAL] = Promise.resolve({ status, body, at });
    };

    it("takes them once", async () => {
        answer({ v: 1, ...want, rows: [row] });
        expect(await takeBootReport(want)).toEqual([row]);
        expect(await takeBootReport(want)).toBeNull();
    });

    it("leaves another user's, shop's or period's rows, a refusal, and an old answer", async () => {
        for (const other of [{ userId: "u-2" }, { tenantId: "t-2" }, { from: "x" }, { to: "x" }]) {
            answer({ v: 1, ...want, ...other, rows: [] });
            expect(await takeBootReport(want)).toBeNull();
        }
        answer(null, 204);
        expect(await takeBootReport(want)).toBeNull();
        answer({ v: 1, ...want, rows: [] }, 200, Date.now() - BOOT_REPORT_MAX_AGE_MS - 1);
        expect(await takeBootReport(want)).toBeNull();
        expect(H.reported).toEqual([]);
    });

    it("reports an answer of another shape and leaves it", async () => {
        answer({ v: 1, ...want, rows: [{ price: "x" }] });
        expect(await takeBootReport(want)).toBeNull();
        expect(H.reported).toHaveLength(1);
    });
});

describe("asking for them", () => {
    const asked = (url: string, period: string | null = null) => {
        const urls: string[] = [];
        const fetch = (input: string) => {
            urls.push(input);
            return Promise.resolve(new Response("{}"));
        };
        const storage = { length: 0, getItem: (key: string) => (key === "finance.period.v1" ? period : null) };
        new Function("window", "location", "fetch", "localStorage", BOOT_SCRIPT)({}, new URL(url), fetch, storage);
        return urls.filter((u) => u.startsWith("/api/boot/report"));
    };

    it("is done on Reports, any tab, and nowhere else", () => {
        expect(asked("https://app.example/reports")).toEqual(["/api/boot/report"]);
        expect(asked("https://app.example/reports?tab=team")).toHaveLength(1);
        expect(asked("https://app.example/orders")).toEqual([]);
        expect(asked("https://app.example/dashboard")).toEqual([]);
    });

    it("sends the period this browser keeps", () => {
        const kept = JSON.stringify({ preset: "ytd", compareMode: "none" });
        const [url] = asked("https://app.example/reports", kept);
        expect(new URL(url, "https://app.example").searchParams.get("period")).toBe(kept);
    });
});
