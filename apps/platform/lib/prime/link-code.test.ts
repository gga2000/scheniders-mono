import { createHash, createHmac, hkdfSync } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PLATFORM_WHATSAPP_TEMPLATES } from "@scheniders/shared/whatsapp-templates";
import { scrubSentryEvent } from "@scheniders/shared/sentry-scrub";
import { fakeServiceClient, type FakeCall, type FakeResult } from "@/lib/testing/fake-service-client";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";

const send = vi.fn();
const env = vi.hoisted(() => ({ SUPABASE_SERVICE_ROLE_KEY: "service-role-root" as string | undefined }));
vi.mock("@/lib/env", () => ({ env }));
vi.mock("@/lib/interakt", () => ({ sendPlatformTemplate: (...args: unknown[]) => send(...args) }));
vi.mock("@/lib/order-telemetry", () => ({ reportOrderError: vi.fn() }));
const captureMessage = vi.hoisted(() => vi.fn());
vi.mock("@sentry/nextjs", () => ({ captureMessage }));
type Limit = { allowed: boolean; remaining: number; resetAt: null; retryAfterSeconds: number; error?: string };
const limiter = vi.hoisted(() => ({ calls: [] as [string, number, number][], answer: (): Limit => ({ allowed: true, remaining: 0, resetAt: null, retryAfterSeconds: 0 }) }));
vi.mock("@/lib/rate-limit", () => ({
    consumeRateLimit: async (key: string, max: number, seconds: number) => {
        limiter.calls.push([key, max, seconds]);
        return limiter.answer();
    },
}));

import {
    alertPrimeLinkCodes,
    checkPrimeLinkCode,
    hashPrimeLinkCode,
    markPrimeLinkCodeLocked,
    primeAccountDigest,
    primeLinkCodeLocked,
    primePhoneDigest,
    primeLinkCodeState,
    sendPrimeLinkCode,
    type PrimeCodeRequest,
} from "./link-code";

type ServiceDb = ReturnType<typeof createSupabaseServiceClient>;

const TENANT = "11111111-1111-4111-8111-111111111111";
const REQUEST: PrimeCodeRequest = { id: "req-1", tenant_id: TENANT, prime_login_id: "07701234567", code_phone: "07709998888" };
const NOW = Date.parse("2026-11-29T12:00:00Z");

function db(respond: (call: FakeCall) => FakeResult = () => ({}), rpc?: (name: string, args: unknown) => FakeResult) {
    const fake = fakeServiceClient(respond, { rpc });
    return { ...fake, db: fake.client as unknown as ServiceDb };
}

/** The latest code row, as prime_link_codes keeps it. */
const latest = (fields: Record<string, unknown> = {}) => ({
    created_at: new Date(NOW - 18_000).toISOString(),
    expires_at: new Date(NOW + 60_000).toISOString(),
    attempts: 0,
    verified_at: null,
    phone: "07709998888",
    prime_login_id: "07701234567",
    ...fields,
});

beforeEach(() => {
    send.mockReset();
    captureMessage.mockReset();
    limiter.calls = [];
    limiter.answer = () => ({ allowed: true, remaining: 0, resetAt: null, retryAfterSeconds: 0 });
    env.SUPABASE_SERVICE_ROLE_KEY = "service-role-root";
});

describe("hashPrimeLinkCode", () => {
    it("ties the code to the request, the account and the phone", () => {
        const hash = hashPrimeLinkCode(REQUEST, "123456");
        expect(hash).toMatch(/^[0-9a-f]{64}$/);
        expect(hashPrimeLinkCode({ ...REQUEST, prime_login_id: "+9647701234567" }, "123456")).toBe(hash);
        expect(hashPrimeLinkCode({ ...REQUEST, id: "req-2" }, "123456")).not.toBe(hash);
        expect(hashPrimeLinkCode({ ...REQUEST, prime_login_id: "07801234567" }, "123456")).not.toBe(hash);
        expect(hashPrimeLinkCode({ ...REQUEST, code_phone: "07801234567" }, "123456")).not.toBe(hash);
        expect(hashPrimeLinkCode(REQUEST, "123457")).not.toBe(hash);
    });

    it("is keyed by the server's secret: a code row cannot be guessed back by hashing the million codes", () => {
        const hash = hashPrimeLinkCode(REQUEST, "123456");
        const plain = createHash("sha256").update(`prime-link:req-1:07701234567:07709998888:123456`).digest("hex");
        expect(hash).not.toBe(plain);
        env.SUPABASE_SERVICE_ROLE_KEY = "another-root";
        expect(hashPrimeLinkCode(REQUEST, "123456")).not.toBe(hash);
    });

    it("refuses to hash without the secret", () => {
        env.SUPABASE_SERVICE_ROLE_KEY = undefined;
        expect(() => hashPrimeLinkCode(REQUEST, "123456")).toThrow("SUPABASE_SERVICE_ROLE_KEY");
    });
});

describe("primeLinkCodeLocked and markPrimeLinkCodeLocked", () => {
    it("asks the database whether this store is locked out of the account's codes, not the account for everyone (TI-R3-03)", async () => {
        const d = db(undefined, () => ({ data: true }));
        expect(await primeLinkCodeLocked(d.db, REQUEST)).toBe(true);
        expect(d.rpcCalls).toEqual([{ name: "prime_link_code_locked_for", args: { _login: "07701234567", _tenant_id: TENANT } }]);
        expect(await primeLinkCodeLocked(db(undefined, () => ({ data: false })).db, REQUEST)).toBe(false);
    });

    it("an answer that is not a yes or no is an error, not 'open'", async () => {
        await expect(primeLinkCodeLocked(db(undefined, () => ({ data: 3 })).db, REQUEST)).rejects.toThrow();
        await expect(primeLinkCodeLocked(db(undefined, () => ({ error: { message: "down" } })).db, REQUEST)).rejects.toThrow("down");
    });

    it("keeps this store's open request as code_locked, never needs_review", async () => {
        const d = db();
        await markPrimeLinkCodeLocked(d.db, REQUEST);
        expect(d.calls[0]).toMatchObject({ table: "prime_link_requests", op: "update", payload: { outcome: "code_locked" } });
        expect(d.calls[0]?.filters).toEqual(
            expect.arrayContaining([
                { method: "eq", args: ["id", "req-1"] },
                { method: "eq", args: ["tenant_id", TENANT] },
                { method: "is", args: ["linked_at", null] },
            ]),
        );
    });
});

describe("primeLinkCodeState", () => {
    const stateWith = (row: unknown) => primeLinkCodeState(db(() => ({ data: row })).db, REQUEST, NOW);

    it("no code yet: one can go now", async () => {
        expect(await stateWith(null)).toEqual({ sent: false, resendIn: 0, sentAt: null });
    });

    it("a code sent 18 seconds ago can be typed, and the next one waits 42 seconds", async () => {
        const row = latest();
        expect(await stateWith(row)).toEqual({ sent: true, resendIn: 42, sentAt: row.created_at });
    });

    it.each([
        ["expired", { expires_at: new Date(NOW - 1).toISOString() }],
        ["locked after five wrong tries", { attempts: 5 }],
        ["already used", { verified_at: new Date(NOW - 5_000).toISOString() }],
        ["for another phone", { phone: "07801234567" }],
        ["for another account", { prime_login_id: "07801234567" }],
    ])("a code %s cannot be typed", async (_label, fields) => {
        expect((await stateWith(latest(fields))).sent).toBe(false);
    });

    it("reads only this request's codes in this store", async () => {
        const d = db(() => ({ data: null }));
        await primeLinkCodeState(d.db, REQUEST, NOW);
        expect(d.calls[0]?.table).toBe("prime_link_codes");
        expect(d.calls[0]?.filters).toEqual(
            expect.arrayContaining([
                { method: "eq", args: ["request_id", "req-1"] },
                { method: "eq", args: ["tenant_id", TENANT] },
            ]),
        );
    });
});

describe("sendPrimeLinkCode", () => {
    const sendDb = () =>
        db((call) => (call.table === "prime_link_codes" && call.op === "insert" ? { data: { id: "code-1" } } : {}));

    it("keeps only the hash, sends the signup template to the phone on the account, and keeps the message id", async () => {
        send.mockResolvedValue({ success: true, messageId: "msg-1" });
        const d = sendDb();
        expect(await sendPrimeLinkCode(d.db, REQUEST)).toEqual({ ok: true });

        const insert = d.calls.find((c) => c.op === "insert")?.payload as Record<string, unknown>;
        const code = (send.mock.calls[0]?.[0] as { bodyValues: string[] }).bodyValues[0] ?? "";
        expect(code).toMatch(/^\d{6}$/);
        expect(insert).toMatchObject({
            request_id: "req-1",
            tenant_id: TENANT,
            prime_login_id: "07701234567",
            phone: "07709998888",
            code_hash: hashPrimeLinkCode(REQUEST, code),
        });
        expect(JSON.stringify(insert)).not.toContain(`"${code}"`);
        expect(send).toHaveBeenCalledWith({
            phone: "07709998888",
            template: PLATFORM_WHATSAPP_TEMPLATES.signupCode,
            bodyValues: [code],
            buttonValues: { "0": [code] },
            label: "prime-link-code",
        });
        expect(d.calls.find((c) => c.op === "update")?.payload).toEqual({ message_id: "msg-1" });
    });

    it("a send WhatsApp refuses removes the record, so the store can ask again at once", async () => {
        send.mockResolvedValue({ success: false, error: "template not approved" });
        const d = sendDb();
        expect(await sendPrimeLinkCode(d.db, REQUEST)).toEqual({ ok: false, error: "template not approved" });
        const removed = d.calls.find((c) => c.op === "delete");
        expect(removed?.table).toBe("prime_link_codes");
        expect(removed?.filters).toContainEqual({ method: "eq", args: ["id", "code-1"] });
    });

    it("sends nothing when the code cannot be recorded", async () => {
        const d = db(() => ({ error: { message: "boom" } }));
        await expect(sendPrimeLinkCode(d.db, REQUEST)).rejects.toThrow("Prime link code not recorded");
        expect(send).not.toHaveBeenCalled();
    });
});

describe("checkPrimeLinkCode", () => {
    it("asks the database with the hash, never the code", async () => {
        const d = db(undefined, () => ({ data: "ok" }));
        expect(await checkPrimeLinkCode(d.db, REQUEST, "123456")).toBe("ok");
        expect(d.rpcCalls).toEqual([
            {
                name: "prime_link_code_check",
                args: { _request_id: "req-1", _tenant_id: TENANT, _code_hash: hashPrimeLinkCode(REQUEST, "123456") },
            },
        ]);
    });

    it("passes on 'account_locked': the account's codes are locked", async () => {
        const d = db(undefined, () => ({ data: "account_locked" }));
        expect(await checkPrimeLinkCode(d.db, REQUEST, "123456")).toBe("account_locked");
        await expect(checkPrimeLinkCode(db(undefined, () => ({ data: "review" })).db, REQUEST, "123456")).rejects.toThrow();
    });

    it("an answer it does not know is an error, not a pass", async () => {
        const d = db(undefined, () => ({ data: "maybe" }));
        await expect(checkPrimeLinkCode(d.db, REQUEST, "123456")).rejects.toThrow();
    });
});

describe("alertPrimeLinkCodes (staff hear of a lock or a phone's day of codes)", () => {
    const OTHER = "22222222-2222-4222-8222-222222222222";
    const THIRD = "33333333-3333-4333-8333-333333333333";
    type Alert = [string, { level: string; tags: Record<string, string>; fingerprint: string[]; extra: Record<string, unknown> }];
    const sent = (): Alert => {
        expect(captureMessage).toHaveBeenCalledTimes(1);
        return captureMessage.mock.calls[0] as Alert;
    };

    it("a lock names the account by digest, the phone's last two digits and every store that typed wrong codes", async () => {
        const d = db(undefined, () => ({ data: [{ tenant_id: THIRD, wrong: 6 }, { tenant_id: OTHER, wrong: 4 }, { tenant_id: OTHER, wrong: 0 }] }));
        await alertPrimeLinkCodes(d.db, "account_locked", REQUEST);
        expect(d.rpcCalls).toEqual([{ name: "prime_link_code_wrong_tries", args: { _login: "07701234567" } }]);
        const [message, context] = sent();
        expect(message).toMatch(/locked/);
        expect(context).toEqual({
            level: "warning",
            tags: { area: "prime-link-code", event: "account_locked" },
            fingerprint: ["prime-link-code", "account_locked", primeAccountDigest("07701234567")],
            extra: { account: primeAccountDigest("07701234567"), number_last2: "88", tenant_ids: [TENANT, OTHER, THIRD].sort(), asking_tenant_id: TENANT },
        });
        const text = JSON.stringify(captureMessage.mock.calls);
        expect(text).not.toContain("07709998888");
        expect(text).not.toContain("07701234567");
        expect(text).not.toContain("7701234567");
    });

    it("a phone's day of codes names the stores that had codes sent to it in the last day", async () => {
        const d = db(() => ({ data: [{ tenant_id: OTHER }, { tenant_id: OTHER }, { tenant_id: TENANT }] }));
        await alertPrimeLinkCodes(d.db, "phone_day_cap", REQUEST);
        expect(d.rpcCalls).toEqual([]);
        expect(d.calls).toHaveLength(1);
        expect(d.calls[0]).toMatchObject({ table: "prime_link_codes", op: "select" });
        expect(d.calls[0]?.filters).toContainEqual({ method: "eq", args: ["phone", "07709998888"] });
        const since = d.calls[0]?.filters.find((f) => f.method === "gte");
        expect(since?.args[0]).toBe("created_at");
        expect(Date.now() - Date.parse(String(since?.args[1]))).toBeGreaterThanOrEqual(24 * 60 * 60 * 1000 - 5_000);
        expect(Date.now() - Date.parse(String(since?.args[1]))).toBeLessThanOrEqual(24 * 60 * 60 * 1000 + 5_000);
        const [, context] = sent();
        expect(context.tags.event).toBe("phone_day_cap");
        expect(context.extra).toEqual({ account: primeAccountDigest("07701234567"), number_last2: "88", tenant_ids: [TENANT, OTHER].sort(), asking_tenant_id: TENANT });
        expect(JSON.stringify(captureMessage.mock.calls)).not.toContain("07709998888");
    });

    it("a store list it cannot read still alerts, with this store and the error", async () => {
        const d = db(undefined, () => ({ error: { message: "statement timeout" } }));
        await alertPrimeLinkCodes(d.db, "account_locked", REQUEST);
        const [, context] = sent();
        expect(context.extra).toMatchObject({ tenant_ids: [TENANT], lookup_error: "statement timeout" });
    });

    it("reaches Sentry as written: the real scrubber blanks none of it, and the login in the request's Prime calls is gone", async () => {
        const named: PrimeCodeRequest = { ...REQUEST, prime_login_id: "merchant_q" };
        await alertPrimeLinkCodes(db(undefined, () => ({ data: [{ tenant_id: OTHER, wrong: 10 }] })).db, "account_locked", named);
        const [message, context] = sent();
        const shops = "https://prime.example/external/merchant-shops/merchant_q";
        const event = scrubSentryEvent({
            message,
            tags: { ...context.tags },
            extra: { ...context.extra },
            breadcrumbs: [{ message: `GET ${shops}`, data: { url: shops, method: "GET", status_code: 200 } }],
        });
        expect(event.message).toBe(message);
        expect(event.tags).toEqual(context.tags);
        expect(event.extra).toEqual({ account: primeAccountDigest("merchant_q"), number_last2: "88", tenant_ids: [TENANT, OTHER].sort(), asking_tenant_id: TENANT });
        const text = JSON.stringify(event);
        expect(text).not.toContain("merchant_q");
        expect(text).not.toContain("07709998888");
        expect(text).not.toContain("[redacted]");
    });

    it("sends one alert an hour per account, event and store, and reads nothing for the ones it skips", async () => {
        const d = db(undefined, () => ({ data: [] }));
        await alertPrimeLinkCodes(d.db, "account_locked", REQUEST);
        expect(limiter.calls).toEqual([[`prime-link-alert:${primeAccountDigest("07701234567")}:account_locked:${TENANT}`, 1, 60 * 60]]);
        expect(captureMessage).toHaveBeenCalledTimes(1);
        limiter.answer = () => ({ allowed: false, remaining: 0, resetAt: null, retryAfterSeconds: 3000 });
        await alertPrimeLinkCodes(d.db, "account_locked", REQUEST);
        await alertPrimeLinkCodes(d.db, "phone_day_cap", REQUEST);
        expect(captureMessage).toHaveBeenCalledTimes(1);
        expect(d.rpcCalls).toHaveLength(1);
        expect(d.calls).toEqual([]);
        expect(limiter.calls[2]?.[0]).toBe(`prime-link-alert:${primeAccountDigest("07701234567")}:phone_day_cap:${TENANT}`);
        expect(JSON.stringify(limiter.calls)).not.toContain("07701234567");
    });

    it("another store locked out of the same account is heard of too, within the hour", async () => {
        const d = db(undefined, () => ({ data: [] }));
        await alertPrimeLinkCodes(d.db, "account_locked", { ...REQUEST, tenant_id: OTHER });
        expect(limiter.calls[0]?.[0]).toBe(`prime-link-alert:${primeAccountDigest("07701234567")}:account_locked:${OTHER}`);
        const [, context] = sent();
        expect(context.extra).toMatchObject({ asking_tenant_id: OTHER });
    });

    it("an alert the limiter cannot count still goes, saying so", async () => {
        limiter.answer = () => ({ allowed: true, remaining: 1, resetAt: null, retryAfterSeconds: 0, error: "redis down" });
        await alertPrimeLinkCodes(db(undefined, () => ({ data: [] })).db, "account_locked", REQUEST);
        const [, context] = sent();
        expect(context.extra).toMatchObject({ limiter_error: "redis down" });
    });

    it("a store list it does not know is an error, not a quiet alert", async () => {
        const d = db(undefined, () => ({ data: [{ store: OTHER }] }));
        await expect(alertPrimeLinkCodes(d.db, "account_locked", REQUEST)).rejects.toThrow();
    });
});

describe("primeAccountDigest", () => {
    it("is one short value per account, however the login is written", () => {
        const digest = primeAccountDigest("07701234567");
        expect(digest).toMatch(/^[0-9a-f]{16}$/);
        expect(primeAccountDigest("+9647701234567")).toBe(digest);
        expect(primeAccountDigest("07801234567")).not.toBe(digest);
    });

    it("is keyed by the server's secret: hashing the phones of Iraq does not find the account", () => {
        const digest = primeAccountDigest("07701234567");
        for (const plain of ["07701234567", "7701234567", "9647701234567"]) {
            expect(createHash("sha256").update(plain).digest("hex").slice(0, 16)).not.toBe(digest);
        }
        expect(hashPrimeLinkCode(REQUEST, "123456").slice(0, 16)).not.toBe(digest);
        env.SUPABASE_SERVICE_ROLE_KEY = "another-root";
        expect(primeAccountDigest("07701234567")).not.toBe(digest);
    });

    it("has a key of its own, kept the same across deploys so one account's alerts stay together", () => {
        const alertKey = Buffer.from(hkdfSync("sha256", "service-role-root", Buffer.alloc(0), "scheniders/platform/prime-link-alert/v1", 32));
        expect(primeAccountDigest("+9647701234567")).toBe(createHmac("sha256", alertKey).update("07701234567").digest("hex").slice(0, 16));
    });
});

describe("primePhoneDigest (TI-R4-02)", () => {
    it("is the same for one phone, differs between phones and does not contain the number", () => {
        expect(primePhoneDigest("07709998888")).toBe(primePhoneDigest("07709998888"));
        expect(primePhoneDigest("07709998888")).not.toBe(primePhoneDigest("07709998889"));
        expect(primePhoneDigest("07709998888")).not.toContain("0770999");
    });
});
