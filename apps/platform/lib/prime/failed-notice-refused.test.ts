import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemorySupabase } from "@/lib/__fixtures__/memory-supabase";

const send = vi.hoisted(() => vi.fn());
vi.mock("@/lib/env", () => ({ env: { VERCEL_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: "app.example.com" } }));
vi.mock("@/lib/interakt", () => ({ sendNamedTemplate: send }));
vi.mock("@/lib/plan-gate", () => ({ shopHasFeature: async () => ({ ok: true, allowed: false }) }));

import { sendPrimeFailedNoticeByHand, sendPrimeFailedNotices } from "./failed-notice";

const SHOP = "t1";
const NOW = Date.parse("2026-12-25T12:00:00Z");
const HOUR = 3_600_000;
const db = new MemorySupabase();
type Db = Parameters<typeof sendPrimeFailedNotices>[0];
const client = db.client() as unknown as Db;
const auto = (now = NOW) => sendPrimeFailedNotices(client, SHOP, now);
const byHand = (now = NOW) => sendPrimeFailedNoticeByHand(client, SHOP, "o1", "u1", now);
const parcel = () => db.rows("prime_shipments")[0];

beforeEach(() => {
    db.tables = {};
    vi.useFakeTimers({ now: NOW });
    send.mockReset().mockResolvedValue({ success: false, error: "Insufficient wallet balance" });
    db.rows("app_settings").push({ tenant_id: SHOP, key: "prime_failed_whatsapp", value: { enabled: true } });
    db.rows("prime_shipments").push({
        id: "s1", tenant_id: SHOP, order_id: "o1", step_code: "RTN_WITHAGENT", status_changed_at: "2026-12-25T11:00:00Z", problem_checked_at: null,
        cancelled_at: null, failed_notice_sent_at: null, failed_notice_sent_by: null, return_reason: null, postpone_reason: null,
        orders: { id: "o1", order_id: "1001", status: "in_transit", phone: "07700000000" },
    });
    return () => vi.useRealTimers();
});

describe("a refused failed-delivery notice (R3-D5)", () => {
    it("never reads as sent, and a person can send it at once", async () => {
        expect(await auto()).toEqual({ sent: 0, failed: 1 });
        expect(parcel()).toMatchObject({ failed_notice_sent_at: null, failed_notice_sent_by: null });
        send.mockResolvedValue({ success: true, messageId: "m1" });
        expect(await byHand()).toBe("sent");
        expect(parcel().failed_notice_sent_at).not.toBeNull();
        expect(await byHand()).toBe("not_sendable");
        expect(send).toHaveBeenCalledTimes(2);
    });

    it("is tried again by the app after three hours, not every five minutes", async () => {
        await auto();
        vi.setSystemTime(NOW + 5 * 60_000);
        expect(await auto(NOW + 5 * 60_000)).toEqual({ sent: 0, failed: 0 });
        send.mockResolvedValue({ success: true });
        vi.setSystemTime(NOW + 3 * HOUR + 60_000);
        expect(await auto(NOW + 3 * HOUR + 60_000)).toEqual({ sent: 1, failed: 0 });
    });

    it("stays claimed when the message may have gone out", async () => {
        send.mockResolvedValue({ success: false, error: "timeout", maybeSent: true });
        expect(await byHand()).toBe("failed");
        expect(await byHand()).toBe("not_sendable");
        expect(send).toHaveBeenCalledTimes(1);
    });
});
