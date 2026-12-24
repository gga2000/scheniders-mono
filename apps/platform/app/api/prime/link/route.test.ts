import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import { fakeServiceClient, type FakeCall, type FakeResult } from "@/lib/testing/fake-service-client";
import type { RequestCaller } from "@/lib/auth/require-request-caller";
import type { PrimeLinkResult } from "@/lib/prime/self-link";
import type { PrimeCodeCheck, PrimeCodeState } from "@/lib/prime/link-code";

const TENANT = "11111111-1111-4111-8111-111111111111";

const state = vi.hoisted(() => ({
    caller: null as RequestCaller | null,
    requirements: [] as string[],
    allowed: true,
    connected: false,
    open: null as Record<string, unknown> | null,
    check: vi.fn(),
    link: vi.fn(),
    key: null as Buffer | null,
    /** Limiter answers by key prefix; any other key is allowed. */
    limits: {} as Record<string, { allowed: boolean; error?: string }>,
    limitKeys: [] as string[],
    /** Each limit asked for, as [key, max, seconds]. */
    limitCalls: [] as [string, number, number][],
    codeState: { sent: false, resendIn: 0, sentAt: null } as PrimeCodeState,
    send: vi.fn(),
    codeCheck: vi.fn(),
    reported: vi.fn(),
    /** Whether this store is locked out of the account's codes (its own ten wrong in a day, or thirty on the account). */
    locked: false,
    lockedAsked: [] as unknown[][],
    markLocked: vi.fn(),
    alert: vi.fn(),
}));

let fake = fakeServiceClient((call) => respond(call));
function respond(call: FakeCall): FakeResult {
    if (call.table === "prime_link_requests" && call.op === "select") return { data: state.open };
    return {};
}

vi.mock("@/lib/auth/require-request-caller", () => ({
    requireRequestCaller: async (_req: Request, requirement: string) => {
        state.requirements.push(requirement);
        return state.caller;
    },
}));
vi.mock("@/lib/supabase-server", () => ({ createSupabaseServiceClient: () => fake.client }));
vi.mock("@/lib/rate-limit", () => ({
    consumeRateLimit: async (key: string, max: number, seconds: number) => {
        state.limitKeys.push(key);
        state.limitCalls.push([key, max, seconds]);
        const set = Object.entries(state.limits).find(([prefix]) => key.startsWith(prefix))?.[1];
        return { allowed: set ? set.allowed : state.allowed, remaining: 0, reset: 0, ...(set?.error ? { error: set.error } : {}) };
    },
    rateLimitHeaders: () => ({}),
}));
vi.mock("@/lib/order-telemetry", () => ({ reportOrderError: (...args: unknown[]) => state.reported(...args) }));
vi.mock("@/lib/prime/server-client", () => ({ getPrimeClient: () => ({ prime: true }) }));
vi.mock("@/lib/prime/connection", () => ({
    loadPrimeLink: async () => (state.connected ? { client: { prime: true }, connection: { merchantLoginId: "m", shopId: 1, branchName: null } } : null),
}));
vi.mock("@/lib/prime/login-seal", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/prime/login-seal")>()),
    primeLoginKeyFromEnv: () => state.key,
}));
vi.mock("@/lib/prime/self-link", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/prime/self-link")>()),
    checkPrimeLinkRequest: (...args: unknown[]) => state.check(...args),
    linkPrimeRequest: (...args: unknown[]) => state.link(...args),
}));
vi.mock("@/lib/prime/link-code", () => ({
    primePhoneDigest: (phone: string) => `digest-${phone}`,
    primeLinkCodeLocked: async (...args: unknown[]) => {
        state.lockedAsked.push(args);
        return state.locked;
    },
    markPrimeLinkCodeLocked: (...args: unknown[]) => state.markLocked(...args),
    alertPrimeLinkCodes: (...args: unknown[]) => state.alert(...args),
    primeLinkCodeState: async () => state.codeState,
    sendPrimeLinkCode: (...args: unknown[]) => state.send(...args),
    checkPrimeLinkCode: (...args: unknown[]) => state.codeCheck(...args),
}));

import { randomBytes } from "node:crypto";
import { openPrimePassword } from "@/lib/prime/login-seal";
import { GET, POST } from "./route";

const post = (body: unknown) =>
    POST(
        new NextRequest("http://localhost/api/prime/link", {
            method: "POST",
            headers: { Authorization: "Bearer t", "content-type": "application/json" },
            body: JSON.stringify(body),
        }),
    );
const get = () => GET(new NextRequest("http://localhost/api/prime/link", { headers: { Authorization: "Bearer t" } }));

/** The check found the account 07701234567, whose phone is 07709998888, and a code proved it. */
const PROVED = { prime_login_id: "07701234567", code_phone: "07709998888", code_verified_login: "07701234567" };
const NEEDS_CODE = { outcome: "needs_code", prime_login_id: "07701234567", code_phone: "07709998888", code_verified_login: null };

const openRow = (fields: Record<string, unknown> = {}) => ({
    id: "req-1",
    tenant_id: TENANT,
    prime_phone: "07701234567",
    created_at: "2026-11-16T00:00:00Z",
    checked_at: "2026-11-16T00:01:00Z",
    outcome: "not_linked",
    prime_shops: null,
    kind: "existing",
    new_name: null,
    new_state: null,
    new_shop_name: null,
    new_login_id: null,
    approved_at: null,
    prime_login_id: null,
    code_phone: null,
    code_verified_login: null,
    ...fields,
});

beforeEach(() => {
    state.caller = { ok: true, userId: "owner-1", tenantId: TENANT, role: "admin", platformAdmin: false, readOnly: false };
    state.requirements = [];
    state.allowed = true;
    state.connected = false;
    state.open = null;
    state.check = vi.fn(async (): Promise<PrimeLinkResult> => ({ outcome: "not_linked" }));
    state.link = vi.fn(async () => "connected");
    state.key = randomBytes(32);
    state.limits = {};
    state.limitKeys = [];
    state.limitCalls = [];
    state.codeState = { sent: false, resendIn: 0, sentAt: null };
    state.send = vi.fn(async () => ({ ok: true }));
    state.codeCheck = vi.fn(async (): Promise<PrimeCodeCheck> => "ok");
    state.reported = vi.fn();
    state.locked = false;
    state.lockedAsked = [];
    state.markLocked = vi.fn(async () => undefined);
    state.alert = vi.fn(async () => undefined);
    fake = fakeServiceClient((call) => respond(call));
});

describe("GET /api/prime/link", () => {
    it("is for store admins only", async () => {
        state.caller = { ok: false, response: NextResponse.json({}, { status: 403 }) };
        expect((await get()).status).toBe(403);
        expect(state.requirements).toEqual(["tenant-admin"]);
    });

    it("shows the open request and why it waits, never the Prime account it found", async () => {
        state.open = openRow({ outcome: "shared_account", prime_shops: [{ id: 1, name: "Someone else's shop" }] });
        const body = await (await get()).json();
        expect(body).toEqual({
            success: true,
            connected: false,
            request: { phone: "07701234567", outcome: "shared_account", checkedAt: "2026-11-16T00:01:00Z", kind: "existing", loginId: null },
        });
    });

    it("shows the shops only while the store picks one of its own", async () => {
        state.open = openRow({ outcome: "choose_shop", prime_shops: [{ id: 1, name: "Main" }, { id: 2, name: "Second" }] });
        const body = (await (await get()).json()) as { request: { shops: unknown } };
        expect(body.request.shops).toEqual([{ id: 1, name: "Main" }, { id: 2, name: "Second" }]);
    });
});

describe("POST /api/prime/link", () => {
    it("a number that is not an Iraqi mobile is refused in Arabic and nothing is saved", async () => {
        const res = await post({ phone: "12345" });
        expect(res.status).toBe(400);
        expect(await res.json()).toMatchObject({ code: "bad_phone", error: expect.stringContaining("رقم موبايل عراقي") });
        expect(fake.calls).toEqual([]);
        expect(state.check).not.toHaveBeenCalled();
    });

    it("saves the store's request with the normalized number and checks it with Prime at once", async () => {
        let reads = 0;
        fake = fakeServiceClient((call) => {
            if (call.op === "select") {
                reads += 1;
                return { data: reads === 1 ? null : openRow({ outcome: null, checked_at: null }) };
            }
            return {};
        });
        const res = await post({ phone: "+964 770 123 4567" });
        expect(res.status).toBe(200);
        const insert = fake.calls.find((c) => c.table === "prime_link_requests" && c.op === "insert");
        expect(insert?.payload).toMatchObject({ tenant_id: TENANT, prime_phone: "07701234567", requested_by: "owner-1", outcome: null });
        expect(state.check).toHaveBeenCalledWith(fake.client, { prime: true }, expect.objectContaining({ id: "req-1", prime_phone: "07701234567" }));
    });

    it("a new number replaces the open request's, and forgets what was found and proved for the old one", async () => {
        state.open = openRow({ outcome: "shared_account", code_verified_login: "07701234567" });
        await post({ phone: "07801234567" });
        const update = fake.calls.find((c) => c.table === "prime_link_requests" && c.op === "update");
        expect(update?.payload).toMatchObject({
            prime_phone: "07801234567",
            outcome: null,
            prime_login_id: null,
            prime_shops: null,
            code_phone: null,
            code_verified_login: null,
            code_verified_at: null,
            approval_reason: null,
        });
        expect(update?.filters).toContainEqual({ method: "is", args: ["linked_at", null] });
        expect(fake.calls.some((c) => c.op === "insert")).toBe(false);
    });

    it("the store picks a shop only when it was asked to", async () => {
        state.open = openRow({ outcome: "not_linked" });
        expect((await post({ shopId: 2 })).status).toBe(409);
        state.open = openRow({ outcome: "choose_shop", prime_shops: [{ id: 2, name: "Second" }], ...PROVED });
        expect((await post({ shopId: 2 })).status).toBe(200);
        expect(state.link).toHaveBeenCalledWith(fake.client, "req-1", 2);
        state.link = vi.fn(async () => "unknown_shop");
        expect((await post({ shopId: 9 })).status).toBe(400);
    });

    it("look again: checks the open request", async () => {
        state.open = openRow();
        expect((await post({ recheck: true })).status).toBe(200);
        expect(state.check).toHaveBeenCalledTimes(1);
    });

    it("too many checks in a minute are refused before Prime is asked", async () => {
        state.allowed = false;
        state.open = openRow();
        expect((await post({ recheck: true })).status).toBe(429);
        expect(state.check).not.toHaveBeenCalled();
    });

    it("a store already linked changes nothing", async () => {
        state.connected = true;
        const res = await post({ phone: "07701234567" });
        expect(await res.json()).toEqual({ success: true, connected: true, request: null });
        expect(fake.calls).toEqual([]);
        expect(state.check).not.toHaveBeenCalled();
    });
});

describe("the code that proves the account (D-01)", () => {
    const FOR_CODE = { id: "req-1", tenant_id: TENANT, prime_login_id: "07701234567", code_phone: "07709998888" };

    it("GET shows the phone on the account by its last two digits only, and where its code stands (TI-R3-04)", async () => {
        state.open = openRow(NEEDS_CODE);
        state.codeState = { sent: true, resendIn: 42, sentAt: "2026-11-29T10:00:00Z" };
        const res = await get();
        const text = await res.text();
        expect(text).not.toContain("07709998888");
        expect(text).not.toContain("999");
        // Of the phone on the account, only the 07 every mobile has and its last two digits.
        expect(String(JSON.parse(text).request.code.phone).replace(/\D/g, "")).toBe("0788");
        expect(JSON.parse(text).request).toMatchObject({
            outcome: "needs_code",
            code: { phone: "07•• ••• ••88", sent: true, resendIn: 42, sentAt: "2026-11-29T10:00:00Z" },
        });
    });

    it("a number the store types for a listed account sends the code at once, to the phone on the account", async () => {
        let reads = 0;
        fake = fakeServiceClient((call) => {
            if (call.table === "prime_link_requests" && call.op === "select") {
                reads += 1;
                return { data: reads === 1 ? null : openRow(reads === 2 ? { outcome: null } : NEEDS_CODE) };
            }
            return {};
        });
        state.check = vi.fn(async (): Promise<PrimeLinkResult> => ({ outcome: "needs_code" }));
        const res = await post({ phone: "07701234567" });
        expect(res.status).toBe(200);
        expect(state.send).toHaveBeenCalledWith(fake.client, FOR_CODE);
        expect(state.limitKeys).toEqual(
            expect.arrayContaining([`prime-link-code:tenant:${TENANT}`, "prime-link-code:phone-day:digest-07709998888"]),
        );
        expect(state.link).not.toHaveBeenCalled();
    });

    it("a code sent a moment ago is still the one to type: no second message", async () => {
        state.open = openRow(NEEDS_CODE);
        state.check = vi.fn(async (): Promise<PrimeLinkResult> => ({ outcome: "needs_code" }));
        state.codeState = { sent: true, resendIn: 30, sentAt: "2026-11-29T10:00:00Z" };
        expect((await post({ phone: "07701234567" })).status).toBe(200);
        expect(state.send).not.toHaveBeenCalled();
    });

    it("a code WhatsApp did not take is an error the store sees, and is reported", async () => {
        state.open = openRow(NEEDS_CODE);
        state.check = vi.fn(async (): Promise<PrimeLinkResult> => ({ outcome: "needs_code" }));
        state.send = vi.fn(async () => ({ ok: false, error: "template not approved" }));
        const res = await post({ phone: "07701234567" });
        expect(res.status).toBe(502);
        expect(await res.json()).toEqual({ success: false, code: "code_send_failed" });
        expect(state.reported).toHaveBeenCalled();
    });

    it("sends again only for a request waiting for its code, and only after the wait", async () => {
        state.open = openRow({ outcome: "not_linked" });
        expect((await post({ sendCode: true })).status).toBe(409);
        state.open = openRow({ ...NEEDS_CODE, kind: "new" });
        expect((await post({ sendCode: true })).status).toBe(409);
        state.open = openRow(NEEDS_CODE);
        state.codeState = { sent: true, resendIn: 42, sentAt: "2026-11-29T10:00:00Z" };
        const waiting = await post({ sendCode: true });
        expect(waiting.status).toBe(429);
        expect(waiting.headers.get("Retry-After")).toBe("42");
        expect(state.send).not.toHaveBeenCalled();
        state.codeState = { sent: false, resendIn: 0, sentAt: "2026-11-29T10:00:00Z" };
        expect((await post({ sendCode: true })).status).toBe(200);
        expect(state.send).toHaveBeenCalledWith(fake.client, FOR_CODE);
    });

    it("sends nothing when the limiter cannot count, or the store or phone had enough codes", async () => {
        state.open = openRow(NEEDS_CODE);
        state.limits = { "prime-link-code:": { allowed: true, error: "redis down" } };
        const down = await post({ sendCode: true });
        expect(down.status).toBe(503);
        expect(await down.json()).toEqual({ success: false, code: "code_unavailable" });
        state.limits = { "prime-link-code:phone-day:": { allowed: false } };
        const many = await post({ sendCode: true });
        expect(many.status).toBe(429);
        expect(await many.json()).toEqual({ success: false, code: "code_too_many" });
        expect(state.send).not.toHaveBeenCalled();
    });

    it("caps codes to one phone at nine a day across all stores, and tells staff when the phone has had them", async () => {
        state.open = openRow(NEEDS_CODE);
        state.limits = { "prime-link-code:phone-day:": { allowed: false } };
        const res = await post({ sendCode: true });
        expect(res.status).toBe(429);
        expect(await res.json()).toEqual({ success: false, code: "code_too_many" });
        expect(state.limitCalls).toContainEqual(["prime-link-code:phone-day:digest-07709998888", 9, 24 * 60 * 60]);
        expect(state.send).not.toHaveBeenCalled();
        expect(state.alert).toHaveBeenCalledTimes(1);
        expect(state.alert).toHaveBeenCalledWith(fake.client, "phone_day_cap", FOR_CODE);
    });

    it("one store gets at most three of a phone's nine codes a day: two other stores spending theirs leave it all three", async () => {
        state.open = openRow(NEEDS_CODE);
        expect((await post({ sendCode: true })).status).toBe(200);
        expect(state.limitCalls).toContainEqual([`prime-link-code:store-phone-day:${TENANT}:digest-07709998888`, 3, 24 * 60 * 60]);
    });

    it("a store over its own share of the phone never counts against the phone, and alerts nobody", async () => {
        state.open = openRow(NEEDS_CODE);
        state.limits = { "prime-link-code:store-phone-day:": { allowed: false } };
        const res = await post({ sendCode: true });
        expect(res.status).toBe(429);
        expect(await res.json()).toEqual({ success: false, code: "code_too_many" });
        expect(state.limitKeys.filter((key) => key.startsWith("prime-link-code:"))).toEqual([
            `prime-link-code:tenant:${TENANT}`,
            `prime-link-code:store-phone-day:${TENANT}:digest-07709998888`,
        ]);
        expect(state.send).not.toHaveBeenCalled();
        expect(state.alert).not.toHaveBeenCalled();
    });

    it("counts sends per store and phone, with no hourly cap other stores share (TI-R3-03)", async () => {
        state.open = openRow(NEEDS_CODE);
        expect((await post({ sendCode: true })).status).toBe(200);
        const keys = state.limitKeys.filter((key) => key.startsWith("prime-link-code:"));
        expect(keys).toEqual([
            `prime-link-code:tenant:${TENANT}`,
            `prime-link-code:store-phone-day:${TENANT}:digest-07709998888`,
            "prime-link-code:phone-day:digest-07709998888",
        ]);
        expect(state.limitCalls).toContainEqual([`prime-link-code:tenant:${TENANT}`, 5, 60 * 60]);
    });

    it("asks whether this store is locked out of the account's codes, for this request's store", async () => {
        state.open = openRow(NEEDS_CODE);
        expect((await post({ sendCode: true })).status).toBe(200);
        expect(state.lockedAsked).toEqual([[fake.client, FOR_CODE]]);
    });

    it("a store locked out of the account's codes gets no more: the request waits as code_locked", async () => {
        state.open = openRow(NEEDS_CODE);
        state.locked = true;
        const res = await post({ sendCode: true });
        expect(res.status).toBe(429);
        expect(await res.json()).toEqual({ success: false, code: "code_account_locked" });
        expect(state.markLocked).toHaveBeenCalledWith(fake.client, FOR_CODE);
        expect(state.send).not.toHaveBeenCalled();
        expect(state.alert).toHaveBeenCalledWith(fake.client, "account_locked", FOR_CODE);
    });

    it("the try that locks the account's codes tells the store so", async () => {
        state.open = openRow(NEEDS_CODE);
        state.codeCheck = vi.fn(async () => "account_locked");
        const res = await post({ code: "123456" });
        expect(res.status).toBe(429);
        expect(await res.json()).toEqual({ success: false, code: "code_account_locked" });
        expect(state.check).not.toHaveBeenCalled();
        expect(state.alert).toHaveBeenCalledWith(fake.client, "account_locked", FOR_CODE);
    });

    it("a code_locked request takes no code and sends none", async () => {
        state.open = openRow({ ...NEEDS_CODE, outcome: "code_locked" });
        expect((await post({ sendCode: true })).status).toBe(409);
        expect((await post({ code: "123456" })).status).toBe(409);
        expect(state.send).not.toHaveBeenCalled();
        expect(state.codeCheck).not.toHaveBeenCalled();
    });

    it("a request row the server cannot read is an error, not a guess", async () => {
        state.open = openRow({ kind: "something_else" });
        await expect(get()).rejects.toThrow();
    });

    it("a right code keeps the proof and checks again with it, which links", async () => {
        state.open = openRow(NEEDS_CODE);
        expect((await post({ code: " 123456 " })).status).toBe(200);
        expect(state.codeCheck).toHaveBeenCalledWith(fake.client, FOR_CODE, "123456");
        expect(state.check).toHaveBeenCalledWith(
            fake.client,
            { prime: true },
            expect.objectContaining({ id: "req-1", code_verified_login: "07701234567" }),
        );
    });

    it.each([
        ["wrong", 422, "code_wrong"],
        ["locked", 429, "code_locked"],
        ["expired", 410, "code_expired"],
        ["not_open", 410, "code_expired"],
    ] as const)("a code the database finds %s is refused (%i %s) and nothing is checked", async (answer, status, code) => {
        state.open = openRow(NEEDS_CODE);
        state.codeCheck = vi.fn(async () => answer);
        const res = await post({ code: "123456" });
        expect(res.status).toBe(status);
        expect(await res.json()).toEqual({ success: false, code });
        expect(state.check).not.toHaveBeenCalled();
        expect(state.alert).not.toHaveBeenCalled();
    });

    it("a code that is not six digits is wrong without asking the database", async () => {
        state.open = openRow(NEEDS_CODE);
        expect((await post({ code: "12a456" })).status).toBe(422);
        expect(state.codeCheck).not.toHaveBeenCalled();
    });

    it("checks no code when the limiter cannot count, or after too many tries", async () => {
        state.open = openRow(NEEDS_CODE);
        state.limits = { "prime-link-code-check:": { allowed: true, error: "redis down" } };
        expect((await post({ code: "123456" })).status).toBe(503);
        state.limits = { "prime-link-code-check:": { allowed: false } };
        expect((await post({ code: "123456" })).status).toBe(429);
        expect(state.codeCheck).not.toHaveBeenCalled();
    });

    it("no code is checked for a request that is not waiting for one", async () => {
        state.open = openRow({ outcome: "choose_shop" });
        expect((await post({ code: "123456" })).status).toBe(409);
        expect(state.codeCheck).not.toHaveBeenCalled();
    });

    it("picking a shop of an account nobody proved checks again instead of linking", async () => {
        state.open = openRow({ outcome: "choose_shop", prime_shops: [{ id: 2, name: "Second" }], prime_login_id: "07701234567", code_verified_login: null });
        expect((await post({ shopId: 2 })).status).toBe(200);
        expect(state.link).not.toHaveBeenCalled();
        expect(state.check).toHaveBeenCalledTimes(1);
        state.open = openRow({ outcome: "choose_shop", prime_shops: [{ id: 2, name: "Second" }], prime_login_id: "07701234567", code_verified_login: "07801234567" });
        await post({ shopId: 2 });
        expect(state.link).not.toHaveBeenCalled();
    });
});

describe("POST /api/prime/link with a new account", () => {
    const account = { name: "متجر سارة", phone: "+964 770 123 4567", state: "BGD", loginId: "sara_shop", password: "pass-1234" };
    /** What our team approved: the same person and shop as `account`. */
    const approvedDetails = { prime_phone: "07701234567", new_name: "متجر سارة", new_state: "BGD", new_shop_name: "متجر سارة" };
    const write = (table: string) => fake.calls.find((c) => c.table === table && c.op !== "select");

    it("saves the password sealed and waits for our team, without asking Prime", async () => {
        const res = await post({ newAccount: account });
        expect(res.status).toBe(200);
        const saved = write("prime_saved_logins")?.payload as { login_id: string; password_sealed: string };
        expect(saved.login_id).toBe("sara_shop");
        expect(saved.password_sealed).not.toContain("pass-1234");
        expect(openPrimePassword(saved.password_sealed, TENANT, state.key as Buffer)).toBe("pass-1234");
        expect(write("prime_link_requests")?.payload).toMatchObject({
            kind: "new",
            prime_phone: "07701234567",
            new_login_id: "sara_shop",
            new_state: "BGD",
            new_shop_name: "متجر سارة",
            approved_at: null,
            outcome: "awaiting_approval",
        });
        expect(JSON.stringify(fake.calls)).not.toContain("pass-1234");
        expect(state.check).not.toHaveBeenCalled();
    });

    it("refuses a governorate, login or password the form does not allow", async () => {
        expect((await post({ newAccount: { ...account, state: "XXX" } })).status).toBe(400);
        expect((await post({ newAccount: { ...account, loginId: "a b" } })).status).toBe(400);
        expect((await post({ newAccount: { ...account, password: "123" } })).status).toBe(400);
        expect(fake.calls.filter((c) => c.op !== "select")).toEqual([]);
    });

    it("stays closed, saving nothing, until the sealing key is set", async () => {
        state.key = null;
        const res = await post({ newAccount: account });
        expect(res.status).toBe(503);
        expect(fake.calls.filter((c) => c.op !== "select")).toEqual([]);
    });

    it("an approved account being opened at Prime cannot change", async () => {
        state.open = openRow({ kind: "new", new_login_id: "sara_shop", approved_at: "2026-11-26T18:00:00Z", outcome: null });
        expect((await post({ newAccount: { ...account, loginId: "other" } })).status).toBe(409);
        expect((await post({ phone: "07701234567" })).status).toBe(409);
    });

    it("a login Prime refused goes again as approved, with the new login", async () => {
        state.open = openRow({ kind: "new", ...approvedDetails, new_login_id: "sara_shop", approved_at: "2026-11-26T18:00:00Z", outcome: "login_taken" });
        expect((await post({ newAccount: { ...account, loginId: "sara_shop2" } })).status).toBe(200);
        expect(write("prime_link_requests")?.payload).toMatchObject({ new_login_id: "sara_shop2", approved_at: "2026-11-26T18:00:00Z", outcome: null });
    });

    it.each([
        ["name", { name: "Someone Else" }],
        ["phone", { phone: "07801234567" }],
        ["shop", { shopName: "Another shop" }],
        ["governorate", { state: "BAS" }],
    ])("a changed %s after a refused login waits for our team again", async (_what, change) => {
        state.open = openRow({ kind: "new", ...approvedDetails, new_login_id: "sara_shop", approved_at: "2026-11-26T18:00:00Z", outcome: "login_taken" });
        expect((await post({ newAccount: { ...account, ...change } })).status).toBe(200);
        expect(write("prime_link_requests")?.payload).toMatchObject({ approved_at: null, outcome: "awaiting_approval" });
    });
});
