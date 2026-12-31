import { beforeEach, describe, expect, it, vi } from "vitest";

const getUser = vi.hoisted(() => vi.fn());
const service = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("@/lib/supabase-server", () => ({
    createSupabaseServerClient: async () => ({ auth: { getUser } }),
    createSupabaseServiceClient: () => service.client,
}));
const consumeRateLimit = vi.hoisted(() => vi.fn());
vi.mock("@/lib/rate-limit", () => ({ consumeRateLimit, rateLimitHeaders: () => ({}) }));
const verifyTurnstile = vi.hoisted(() => vi.fn());
vi.mock("@/lib/turnstile", () => ({ verifyTurnstile }));
vi.mock("@/lib/tenant", () => ({
    generateSlug: () => "noor",
    ensureUniqueSlug: async () => "noor",
    isSlugFree: async () => true,
    suggestFreeSlug: async () => "noor-2",
}));
const phoneCode = vi.hoisted(() => ({ on: false, spend: vi.fn(), release: vi.fn(), link: vi.fn(), welcome: vi.fn() }));
vi.mock("@/lib/signup-phone-code", () => ({
    loadSignupWhatsApp: async () => ({ phone_code: phoneCode.on, welcome: false, welcome_video_url: null }),
    spendSignupProof: phoneCode.spend,
    releaseSignupProof: phoneCode.release,
    linkSignupProof: phoneCode.link,
    sendSignupWelcome: phoneCode.welcome,
}));
const recordPasswordStrength = vi.hoisted(() => vi.fn());
vi.mock("@/lib/password-reminder", () => ({ recordPasswordStrength }));
const reportOrderError = vi.hoisted(() => vi.fn());
vi.mock("@/lib/order-telemetry", () => ({ reportOrderError }));
const later = vi.hoisted(() => [] as (() => unknown)[]);
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), after: (task: () => unknown) => later.push(task) }));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_STOREFRONT_ROOT_DOMAIN: "usefermi.com" } }));

import { NextRequest } from "next/server";
import { TERMS_VERSION } from "@/lib/legal-contact";
import { fakeServiceClient, type FakeAuthOptions, type FakeCall, type FakeResult } from "@/lib/testing/fake-service-client";
import { TEST_USER_ID } from "@/lib/testing/signed-in-session";
import { POST } from "./route";

const PROOF = "0b2d2f2e-7c1a-4d1e-9a55-0f6d5c1b2a3e";
const shop = { business_name: "نور", business_types: ["perfume"], slug: "noor", contact_phone: "07701234567", city: "بغداد", terms_version: TERMS_VERSION };

/** The account in this browser: Google's own, until a test says otherwise. */
function signedIn(account: Record<string, unknown> | null = {}) {
    const google = { email: "Owner@example.com", email_verified: true };
    const user = { id: TEST_USER_ID, email: "owner@example.com", app_metadata: {}, identities: [{ provider: "google", identity_data: google }] };
    getUser.mockResolvedValue(account === null ? { data: { user: null }, error: { message: "Auth session missing!" } } : { data: { user: { ...user, ...account } }, error: null });
}

let db: ReturnType<typeof fakeServiceClient>;
/** The database, which answers as for a first shop; `special` answers first. */
function database(special: (call: FakeCall) => FakeResult | undefined = () => undefined, options?: FakeAuthOptions) {
    db = fakeServiceClient((call) => {
        const answer = special(call);
        if (answer) return answer;
        if (call.table === "tenants" && call.op !== "delete") return { data: { id: "tenant-1", slug: "noor", metadata: null, trial_ends_at: "2027-01-01T00:00:00Z" } };
        return {};
    }, options);
    service.client = db.client;
}
const writes = (table: string) => db.calls.filter((call) => call.table === table && call.op !== "select");

const post = (body: unknown = shop, headers: Record<string, string> = {}) =>
    POST(
        new NextRequest("https://app.test/api/auth/signup/google", {
            method: "POST",
            headers: { "content-type": "application/json", origin: "https://app.test", "x-forwarded-for": "203.0.113.9", ...headers },
            body: JSON.stringify(body),
        }),
    );

beforeEach(() => {
    vi.clearAllMocks();
    phoneCode.on = false;
    phoneCode.spend.mockResolvedValue(true);
    consumeRateLimit.mockResolvedValue({ allowed: true, remaining: 9, resetAt: null, retryAfterSeconds: 0 });
    verifyTurnstile.mockResolvedValue({ ok: true, skipped: false });
    signedIn();
    database();
});

describe("POST /api/auth/signup/google", () => {
    it("makes the shop of the Google account this browser holds, and says the owner is in", async () => {
        const res = await post();
        expect(res.status).toBe(201);
        expect(await res.json()).toMatchObject({ success: true, signed_in: true, user_id: TEST_USER_ID, tenant_id: "tenant-1", tenant_slug: "noor" });
        expect(writes("tenants")[0]?.payload).toMatchObject({
            business_name: "نور",
            slug: "noor",
            plan: "growth",
            status: "trial",
            contact_email: "owner@example.com",
            contact_phone: "07701234567",
            city: "بغداد",
        });
        expect(writes("user_profiles")[0]?.payload).toMatchObject({ id: TEST_USER_ID, email: "owner@example.com", role: "admin", current_tenant_id: "tenant-1" });
        expect(writes("tenant_members")[0]?.payload).toMatchObject({ tenant_id: "tenant-1", user_id: TEST_USER_ID, role: "admin", status: "active" });
        expect(writes("subscriptions")).toHaveLength(1);
        expect(writes("wallet")).toHaveLength(1);
        // Google has proven the email and there is no password: nothing to mail, nothing to be asked for later.
        expect(db.rpcCalls).toEqual([]);
        expect(recordPasswordStrength).not.toHaveBeenCalled();
        expect(reportOrderError).not.toHaveBeenCalled();
    });

    it("saves that the owner agreed to the terms before anything is made, only for the version the page shows", async () => {
        await post();
        expect(db.updatedUsers).toEqual([{ id: TEST_USER_ID, attributes: { app_metadata: { terms: { version: TERMS_VERSION, accepted_at: expect.any(String) } } } }]);
        database();
        await post({ ...shop, terms_version: "2020-01-01" });
        expect(db.updatedUsers).toEqual([]);

        database(undefined, { updateUserError: { message: "busy" } });
        phoneCode.on = true;
        const res = await post({ ...shop, phone_proof: PROOF });
        expect(res.status).toBe(500);
        expect(writes("tenants")).toEqual([]);
        expect(phoneCode.release).toHaveBeenCalledWith(db.client, PROOF);
    });

    it.each([
        ["nobody is signed in", null],
        ["the account came with an email and a password", { identities: [{ provider: "email", identity_data: { email: "owner@example.com" } }] }],
        ["Google holds another address", { identities: [{ provider: "google", identity_data: { email: "other@example.com", email_verified: true } }] }],
        ["it is a staff member's look-only account", { app_metadata: { support_viewer: true } }],
    ])("makes nothing when %s", async (_why, account) => {
        signedIn(account);
        const res = await post();
        expect(res.status).toBe(401);
        expect(await res.json()).toMatchObject({ code: "google_gone" });
        expect(db.calls).toEqual([]);
    });

    it("makes no second shop for an account that has one", async () => {
        database((call) => (call.table === "user_profiles" && call.op === "select" ? { data: { id: TEST_USER_ID } } : undefined));
        const res = await post();
        expect(res.status).toBe(409);
        expect(await res.json()).toMatchObject({ code: "has_shop" });
        expect(verifyTurnstile).not.toHaveBeenCalled();
        expect(writes("tenants")).toEqual([]);
    });

    it("takes the second shop away again when the button was pressed twice at once", async () => {
        database((call) => (call.table === "user_profiles" && call.op === "insert" ? { error: { message: "duplicate key", code: "23505" } } : undefined));
        const res = await post();
        expect(res.status).toBe(409);
        expect(await res.json()).toMatchObject({ code: "has_shop" });
        expect(writes("tenants").map((call) => call.op)).toEqual(["insert", "delete"]);
        // The account is its owner's Google account, not one made here.
        expect(db.deletedUsers).toEqual([]);
    });

    it("keeps the account when the shop could not be made, and gives the phone's proof back", async () => {
        phoneCode.on = true;
        database((call) => (call.table === "tenants" ? { data: null, error: { message: "timeout" } } : undefined));
        const res = await post({ ...shop, phone_proof: PROOF });
        expect(res.status).toBe(500);
        expect(db.deletedUsers).toEqual([]);
        expect(phoneCode.release).toHaveBeenCalledWith(db.client, PROOF);
    });

    it("stops at the same checks as a sign-up with an email", async () => {
        consumeRateLimit.mockResolvedValueOnce({ allowed: false, remaining: 0, resetAt: new Date(), retryAfterSeconds: 60 });
        expect((await post()).status).toBe(429);
        verifyTurnstile.mockResolvedValueOnce({ ok: false, reason: "rejected" });
        expect(await (await post()).json()).toMatchObject({ code: "captcha_failed" });
        expect(await (await post({ ...shop, business_name: " " })).json()).toMatchObject({ code: "invalid", field: "business_name" });
        expect(await (await post({ ...shop, slug: "admin" })).json()).toMatchObject({ code: "slug_invalid" });
        phoneCode.on = true;
        expect(await (await post()).json()).toMatchObject({ code: "phone_unverified" });
        expect(writes("tenants")).toEqual([]);
        expect(db.updatedUsers).toEqual([]);
    });

    it("refuses a form sent from another page, such as a store's", async () => {
        expect((await post(shop, { origin: "https://noor.usefermi.com" })).status).toBe(403);
        expect(getUser).not.toHaveBeenCalled();
        expect(db.calls).toEqual([]);
    });

    it("takes the owner off the staff's list of people waiting for a shop", async () => {
        await post();
        const [closed] = writes("access_requests");
        expect(closed?.payload).toMatchObject({ status: "approved" });
        expect(closed?.filters).toEqual([
            { method: "eq", args: ["user_id", TEST_USER_ID] },
            { method: "eq", args: ["status", "pending"] },
        ]);

        database((call) => (call.table === "access_requests" ? { error: { message: "busy" } } : undefined));
        expect((await post()).status).toBe(201);
        expect(reportOrderError).toHaveBeenCalledWith(expect.any(Error), { operation: "signup-access-request" });
    });

    it("marks the visit that gave a number as ended in this shop", async () => {
        await post({ ...shop, start_id: PROOF });
        for (const task of later.splice(0)) await task();
        const [ended] = writes("signup_starts");
        expect(ended?.payload).toEqual({ finished_at: expect.any(String), tenant_id: "tenant-1" });
        expect(ended?.filters).toContainEqual({ method: "eq", args: ["id", PROOF] });
    });
});
