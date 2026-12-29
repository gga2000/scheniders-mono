import { beforeEach, describe, expect, it, vi } from "vitest";

const getUserById = vi.fn();
const consumeRateLimit = vi.fn();
const verifyTurnstile = vi.fn();
const emailInUse = vi.fn();
const changeSignupEmail = vi.fn();
const loadSignupWhatsApp = vi.fn();
const spendSignupProof = vi.fn();
const linkSignupProof = vi.fn();
const releaseSignupProof = vi.fn();
const reportOrderError = vi.fn();
const tenantUpdates: Record<string, unknown>[] = [];
let storeRow: Record<string, unknown>;

function from(table: string) {
    if (table === "user_profiles") {
        return {
            select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: { current_tenant_id: "t1" }, error: null }) }) }),
        };
    }
    return {
        select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: storeRow, error: null }) }) }),
        update: (row: Record<string, unknown>) => ({
            eq: () => {
                tenantUpdates.push(row);
                return Promise.resolve({ error: null });
            },
        }),
    };
}

vi.mock("@/lib/supabase-server", () => ({
    createSupabaseServiceClient: () => ({ from, auth: { admin: { getUserById } } }),
}));
vi.mock("@/lib/rate-limit", () => ({
    consumeRateLimit: (...args: unknown[]) => consumeRateLimit(...args),
    rateLimitHeaders: () => ({ "Retry-After": "60" }),
}));
vi.mock("@/lib/order-telemetry", () => ({ reportOrderError: (...args: unknown[]) => reportOrderError(...args) }));
vi.mock("@/lib/turnstile", () => ({ verifyTurnstile: (...args: unknown[]) => verifyTurnstile(...args) }));
vi.mock("@/lib/signup-fix", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/signup-fix")>()),
    emailInUse: (...args: unknown[]) => emailInUse(...args),
    changeSignupEmail: (...args: unknown[]) => changeSignupEmail(...args),
}));
vi.mock("@/lib/signup-phone-code", () => ({
    loadSignupWhatsApp: (...args: unknown[]) => loadSignupWhatsApp(...args),
    spendSignupProof: (...args: unknown[]) => spendSignupProof(...args),
    linkSignupProof: (...args: unknown[]) => linkSignupProof(...args),
    releaseSignupProof: (...args: unknown[]) => releaseSignupProof(...args),
}));

import { NextRequest } from "next/server";
import { newSignupWaitTicket } from "@/lib/signup-wait";
import { POST } from "./route";

const USER = "a0000000-0000-4000-8000-000000000001";
const PROOF = "b0000000-0000-4000-8000-000000000002";
const { ticket, hash } = newSignupWaitTicket();

function request(body: Record<string, unknown>) {
    return new NextRequest("https://app.test/api/auth/signup/fix", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.9" },
        body: JSON.stringify({ user_id: USER, ticket, captcha_token: "tok", ...body }),
    });
}

function account(fields: Record<string, unknown> = {}) {
    return {
        data: {
            user: {
                id: USER,
                email: "shop@gmial.com",
                created_at: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
                email_confirmed_at: null,
                app_metadata: { provider: "email", signup_wait: hash },
                ...fields,
            },
        },
        error: null,
    };
}

describe("POST /api/auth/signup/fix", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        tenantUpdates.length = 0;
        storeRow = {
            contact_phone: "07801111111",
            store_config: { contact: { whatsapp_number: "07801111111" } },
            store_config_v2: { commerce: { whatsapp_number: "07801111111", enable_whatsapp_order: true } },
        };
        consumeRateLimit.mockResolvedValue({ allowed: true, remaining: 5, resetAt: null, retryAfterSeconds: 0 });
        verifyTurnstile.mockResolvedValue({ ok: true, skipped: false });
        getUserById.mockResolvedValue(account());
        emailInUse.mockResolvedValue(false);
        changeSignupEmail.mockResolvedValue({ ok: true });
        loadSignupWhatsApp.mockResolvedValue({ phone_code: false });
        spendSignupProof.mockResolvedValue(true);
    });

    it("moves the account to the fixed email and answers what is saved now", async () => {
        const res = await POST(request({ email: " Shop@Gmail.com " }));
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ success: true, data: { email: "shop@gmail.com", contact_phone: "07801111111" } });
        expect(changeSignupEmail).toHaveBeenCalledWith(
            expect.anything(),
            { userId: USER, from: "shop@gmial.com", to: "shop@gmail.com" },
            "https://app.test/api/auth/callback?next=/orders",
        );
    });

    it("answers nothing about an account without its ticket", async () => {
        getUserById.mockResolvedValue(account({ app_metadata: { signup_wait: newSignupWaitTicket().hash } }));
        const res = await POST(request({ email: "shop@gmail.com" }));
        expect(res.status).toBe(404);
        expect(changeSignupEmail).not.toHaveBeenCalled();
    });

    it("refuses once the email is confirmed: the owner changes it signed in", async () => {
        getUserById.mockResolvedValue(account({ email_confirmed_at: new Date().toISOString() }));
        const res = await POST(request({ email: "shop@gmail.com" }));
        expect(res.status).toBe(409);
        expect((await res.json()).code).toBe("confirmed");
        expect(changeSignupEmail).not.toHaveBeenCalled();
    });

    it("refuses an account its owner is already in, also while a mail goes out and it reads as unconfirmed", async () => {
        getUserById.mockResolvedValue(account({ app_metadata: { signup_wait: hash, email_unproven: true } }));
        const res = await POST(request({ email: "shop@gmail.com", contact_phone: "07802222222" }));
        expect(res.status).toBe(409);
        expect((await res.json()).code).toBe("confirmed");
        expect(changeSignupEmail).not.toHaveBeenCalled();
        expect(tenantUpdates).toEqual([]);
    });

    it("refuses after the sign-up page's time has run out", async () => {
        getUserById.mockResolvedValue(account({ created_at: new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString() }));
        expect((await POST(request({ email: "shop@gmail.com" }))).status).toBe(410);
    });

    it("says when the fixed email already has an account, and changes nothing", async () => {
        emailInUse.mockResolvedValue(true);
        const res = await POST(request({ email: "taken@gmail.com" }));
        expect(res.status).toBe(409);
        expect((await res.json()).code).toBe("email_taken");
        expect(changeSignupEmail).not.toHaveBeenCalled();
    });

    it("passes on the auth server's pause between two mails", async () => {
        changeSignupEmail.mockResolvedValue({ ok: false, waitSeconds: 40 });
        const res = await POST(request({ email: "shop@gmail.com" }));
        expect(res.status).toBe(429);
        expect(await res.json()).toEqual({ success: false, code: "wait", retry_after: 40 });
    });

    it("says the account is confirmed when the old link confirmed it meanwhile", async () => {
        changeSignupEmail.mockResolvedValue({ ok: false, confirmed: true });
        const res = await POST(request({ email: "shop@gmail.com" }));
        expect(res.status).toBe(409);
        expect((await res.json()).code).toBe("confirmed");
    });

    it("reports a mail that failed, and says so", async () => {
        changeSignupEmail.mockResolvedValue({ ok: false, error: new Error("smtp down") });
        const res = await POST(request({ email: "shop@gmail.com" }));
        expect(res.status).toBe(502);
        expect(reportOrderError).toHaveBeenCalled();
    });

    it("refuses a CAPTCHA that did not pass before touching the account", async () => {
        verifyTurnstile.mockResolvedValue({ ok: false, reason: "rejected" });
        const res = await POST(request({ email: "shop@gmail.com" }));
        expect(res.status).toBe(403);
        expect(getUserById).not.toHaveBeenCalled();
    });

    it("saves a fixed phone as the owner's mobile and the store's WhatsApp", async () => {
        const res = await POST(request({ contact_phone: "٠٧٨٠ ٢٢٢ ٢٢٢٢" }));
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ success: true, data: { email: "shop@gmial.com", contact_phone: "07802222222" } });
        expect(tenantUpdates).toEqual([
            {
                contact_phone: "07802222222",
                contact_phone_verified_at: null,
                store_config: { contact: { whatsapp_number: "07802222222" } },
                store_config_v2: { commerce: { whatsapp_number: "07802222222", enable_whatsapp_order: true } },
            },
        ]);
        expect(changeSignupEmail).not.toHaveBeenCalled();
    });

    it("refuses a number that is not an Iraqi mobile", async () => {
        const res = await POST(request({ contact_phone: "12345" }));
        expect(res.status).toBe(400);
        expect(await res.json()).toEqual({ success: false, code: "invalid", field: "contact_phone" });
    });

    it("needs a proven number while the console's code switch is on", async () => {
        loadSignupWhatsApp.mockResolvedValue({ phone_code: true });
        const refused = await POST(request({ contact_phone: "07802222222" }));
        expect(refused.status).toBe(422);
        expect(tenantUpdates).toEqual([]);

        const res = await POST(request({ contact_phone: "07802222222", phone_proof: PROOF }));
        expect(res.status).toBe(200);
        expect(spendSignupProof).toHaveBeenLastCalledWith(expect.anything(), PROOF, "07802222222");
        expect(linkSignupProof).toHaveBeenCalledWith(expect.anything(), PROOF, "t1");
        expect(tenantUpdates[0]?.contact_phone_verified_at).toEqual(expect.any(String));
    });

    it("needs something to fix", async () => {
        expect((await POST(request({}))).status).toBe(400);
    });
});
