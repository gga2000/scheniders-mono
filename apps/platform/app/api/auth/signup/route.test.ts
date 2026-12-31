import { TERMS_VERSION } from "@/lib/legal-contact";
import { beforeEach, describe, expect, it, vi } from "vitest";

const createUser = vi.fn();
const tableInserts: { table: string; row: Record<string, unknown> }[] = [];
const tableUpdates: { table: string; row: Record<string, unknown> }[] = [];
/** Errors by table, for the inserts, updates and upserts that are awaited as they are. */
const tableErrors = new Map<string, { message: string }>();
const tableUpserts: { table: string; rows: unknown; options?: unknown }[] = [];
const consumeRateLimit = vi.fn();
const verifyTurnstile = vi.fn();
/** Results for the tenants insert, in call order; empty means success. */
const tenantResults: { data: unknown; error: unknown }[] = [];
const slugs = vi.fn();
const slugFree = vi.fn();
const freeSuggestion = vi.fn();

function table(name: string) {
    const chain: Record<string, unknown> = {};
    chain.insert = (row: Record<string, unknown>) => {
        tableInserts.push({ table: name, row });
        return chain;
    };
    chain.upsert = (rows: unknown, options?: unknown) => {
        tableUpserts.push({ table: name, rows, options });
        return Promise.resolve({ error: tableErrors.get(name) ?? null });
    };
    chain.update = (row: Record<string, unknown>) => {
        tableUpdates.push({ table: name, row });
        return chain;
    };
    chain.select = () => chain;
    chain.eq = () => chain;
    chain.is = () => chain;
    chain.single = () =>
        Promise.resolve(
            (name === "tenants" && tenantResults.shift()) || { data: { id: "tenant-1", slug: "shop" }, error: null },
        );
    chain.then = (resolve: (v: { error: { message: string } | null }) => unknown) => resolve({ error: tableErrors.get(name) ?? null });
    return chain;
}

/** Letting the owner in: every step's answer, and the order they were taken in. */
const door = vi.hoisted(() => ({
    steps: [] as string[],
    resend: vi.fn(),
    open: vi.fn(),
    signIn: vi.fn(),
    signOut: vi.fn(),
    setSession: vi.fn(),
    deleteUser: vi.fn(),
}));
vi.mock("@/lib/supabase-server", () => {
    const step = (name: "resend" | "open" | "signIn" | "signOut" | "setSession") => (...args: unknown[]) => {
        door.steps.push(name);
        return door[name](...args);
    };
    return {
        createSupabaseServiceClient: () => ({
            auth: { admin: { createUser, deleteUser: door.deleteUser }, resend: step("resend"), signInWithPassword: step("signIn") },
            rpc: step("open"),
            from: (name: string) => table(name),
        }),
        createSupabaseServerClient: async () => ({ auth: { signOut: step("signOut"), setSession: step("setSession") } }),
    };
});
vi.mock("@/lib/tenant", () => ({
    generateSlug: () => "shop",
    ensureUniqueSlug: (...args: unknown[]) => slugs(...args),
    isSlugFree: (...args: unknown[]) => slugFree(...args),
    suggestFreeSlug: (...args: unknown[]) => freeSuggestion(...args),
}));
vi.mock("@/lib/rate-limit", () => ({
    consumeRateLimit: (...args: unknown[]) => consumeRateLimit(...args),
    rateLimitHeaders: () => ({ "Retry-After": "60" }),
}));
vi.mock("@/lib/order-telemetry", () => ({ reportOrderError: vi.fn() }));
vi.mock("@/lib/turnstile", () => ({
    verifyTurnstile: (...args: unknown[]) => verifyTurnstile(...args),
}));
const phoneCode = vi.hoisted(() => ({
    settings: { phone_code: false, welcome: false, welcome_video_url: null as string | null },
    spend: vi.fn(),
    release: vi.fn(),
    link: vi.fn(),
    welcome: vi.fn(),
    later: [] as (() => unknown)[],
}));
vi.mock("@/lib/signup-phone-code", () => ({
    loadSignupWhatsApp: async () => phoneCode.settings,
    spendSignupProof: (...args: unknown[]) => phoneCode.spend(...args),
    releaseSignupProof: (...args: unknown[]) => phoneCode.release(...args),
    linkSignupProof: (...args: unknown[]) => phoneCode.link(...args),
    sendSignupWelcome: (...args: unknown[]) => phoneCode.welcome(...args),
}));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_STOREFRONT_ROOT_DOMAIN: "scheniders.com" } }));
vi.mock("next/server", async (importOriginal) => ({
    ...(await importOriginal<typeof import("next/server")>()),
    after: (task: () => unknown) => phoneCode.later.push(task),
}));

import { AuthApiError, AuthWeakPasswordError } from "@supabase/supabase-js";
import { NextRequest } from "next/server";
import { POST } from "./route";
import { reportOrderError } from "@/lib/order-telemetry";
import { BUSINESS_TYPE_IDS } from "@/lib/business-types";
import { signupWaitTicketMatches } from "@/lib/signup-wait";

function request(body: Record<string, unknown>, headers: Record<string, string> = { "x-forwarded-for": "203.0.113.9" }) {
    return new NextRequest("https://app.test/api/auth/signup", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "https://app.test", ...headers },
        body: JSON.stringify(body),
    });
}

const base = { email: "a@b.co", password: "password1", business_name: "Shop" };

describe("POST /api/auth/signup", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        tableInserts.length = 0;
        tableUpserts.length = 0;
        tableUpdates.length = 0;
        tableErrors.clear();
        tenantResults.length = 0;
        // clearAllMocks keeps queued answers a test did not use.
        slugs.mockReset();
        slugs.mockResolvedValueOnce("shop").mockResolvedValueOnce("shop-1").mockResolvedValue("shop-2");
        consumeRateLimit.mockResolvedValue({ allowed: true, remaining: 9, resetAt: null, retryAfterSeconds: 0 });
        createUser.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
        verifyTurnstile.mockResolvedValue({ ok: true, skipped: false });
        slugFree.mockResolvedValue(true);
        freeSuggestion.mockResolvedValue("noor-2");
        phoneCode.settings = { phone_code: false, welcome: false, welcome_video_url: null };
        phoneCode.spend.mockResolvedValue(true);
        phoneCode.later.length = 0;
        door.steps.length = 0;
        door.resend.mockResolvedValue({ error: null });
        door.open.mockResolvedValue({ data: true, error: null });
        door.signIn.mockResolvedValue({ data: { session: { access_token: "access", refresh_token: "refresh" } }, error: null });
        door.signOut.mockResolvedValue({ error: null });
        door.setSession.mockResolvedValue({ error: null });
    });

    it("ignores a plan sent in the body: the server picks the trial plan", async () => {
        const res = await POST(request({ ...base, plan: "enterprise" }));
        expect(res.status).toBe(201);
        const tenant = tableInserts.find((i) => i.table === "tenants");
        const sub = tableInserts.find((i) => i.table === "subscriptions");
        expect(tenant?.row.plan).toBe("growth");
        expect(sub?.row.plan).toBe("growth");
    });

    it("rate limits per client IP before creating any account", async () => {
        consumeRateLimit.mockResolvedValue({ allowed: false, remaining: 0, resetAt: new Date(), retryAfterSeconds: 60 });
        const res = await POST(request(base));
        expect(res.status).toBe(429);
        expect(createUser).not.toHaveBeenCalled();
        expect(consumeRateLimit.mock.calls[0][0]).toBe("signup-request:203.0.113.9");
    });

    it("stops the eleventh real try, and lets empty or robot requests spend none of the ten", async () => {
        const keys = () => consumeRateLimit.mock.calls.map((call) => call[0]);
        expect((await POST(request({}))).status).toBe(400);
        verifyTurnstile.mockResolvedValueOnce({ ok: false, reason: "rejected" });
        expect((await POST(request(base))).status).toBe(403);
        expect(keys()).toEqual(["signup-request:203.0.113.9", "signup-request:203.0.113.9"]);

        consumeRateLimit.mockImplementation(async (key: string) => ({
            allowed: !key.startsWith("signup:"), remaining: 0, resetAt: new Date(), retryAfterSeconds: 60,
        }));
        expect((await POST(request(base))).status).toBe(429);
        expect(createUser).not.toHaveBeenCalled();
    });

    it("checks the captcha token with the client IP before creating any account", async () => {
        const res = await POST(request({ ...base, captcha_token: "tok-1" }));
        expect(res.status).toBe(201);
        expect(verifyTurnstile).toHaveBeenCalledWith("tok-1", "203.0.113.9");
    });

    it("refuses a missing or rejected captcha token and creates nothing", async () => {
        verifyTurnstile.mockResolvedValue({ ok: false, reason: "rejected" });
        const res = await POST(request(base));
        expect(res.status).toBe(403);
        expect(await res.json()).toMatchObject({ code: "captcha_failed" });
        expect(createUser).not.toHaveBeenCalled();
        expect(tableInserts).toHaveLength(0);
    });

    it("fails closed when Cloudflare cannot be reached", async () => {
        verifyTurnstile.mockResolvedValue({ ok: false, reason: "unavailable" });
        const res = await POST(request({ ...base, captcha_token: "tok-1" }));
        expect(res.status).toBe(503);
        expect(createUser).not.toHaveBeenCalled();
    });

    describe("the owner walks straight in, before the email is confirmed (Ali, 25 Dec)", () => {
        it("mails the link while the account is still unconfirmed, then opens it and signs this browser in", async () => {
            const res = await POST(request(base));
            expect(res.status).toBe(201);
            expect(createUser).toHaveBeenCalledWith(expect.objectContaining({ email: "a@b.co", email_confirm: false }));
            expect(door.steps).toEqual(["resend", "open", "signIn", "signOut", "setSession"]);
            expect(door.resend).toHaveBeenCalledWith({
                type: "signup",
                email: "a@b.co",
                options: { emailRedirectTo: "https://app.test/api/auth/callback?next=/orders" },
            });
            expect(door.open).toHaveBeenCalledWith("auth_open_unproven_account", { p_user_id: "user-1" });
            expect(door.signIn).toHaveBeenCalledWith({ email: "a@b.co", password: "password1" });
            expect(door.setSession).toHaveBeenCalledWith({ access_token: "access", refresh_token: "refresh" });
            const body = await res.json();
            expect(body).toMatchObject({ signed_in: true });
            expect(body).not.toHaveProperty("mail_sent");
            expect(JSON.stringify(body)).not.toMatch(/access|refresh/);
            expect(res.headers.get("Cache-Control")).toBe("no-store");
        });

        it("opens the shop even when the mail did not go out, and reports the mail", async () => {
            door.resend.mockResolvedValue({ error: { message: "smtp is down" } });
            const res = await POST(request(base));
            expect(await res.json()).toMatchObject({ signed_in: true });
            expect(reportOrderError).toHaveBeenCalledWith(expect.any(Error), { operation: "signup-confirm-mail" });
        });

        it("does not hold the owner for a slow mail server, and moves its late link when it comes", async () => {
            vi.useFakeTimers();
            try {
                let mailed: (answer: { error: null }) => void = () => {};
                door.resend.mockReturnValue(new Promise((resolve) => (mailed = resolve)));
                const answer = POST(request(base));
                await vi.advanceTimersByTimeAsync(5_000);
                expect(await (await answer).json()).toMatchObject({ signed_in: true });
                expect(door.open).toHaveBeenCalledTimes(1);

                const [afterwards] = phoneCode.later;
                const done = afterwards();
                await vi.advanceTimersByTimeAsync(1_000);
                expect(door.open).toHaveBeenCalledTimes(1);
                mailed({ error: null });
                await done;
                expect(door.open).toHaveBeenCalledTimes(2);
            } finally {
                vi.useRealTimers();
            }
        });

        it.each([
            ["the database cannot open the account", () => door.open.mockResolvedValue({ data: null, error: { message: "no such function" } })],
            ["the account is not one to open", () => door.open.mockResolvedValue({ data: false, error: null })],
            ["the auth server refuses the sign-in", () => door.signIn.mockResolvedValue({ data: { session: null }, error: { message: "busy" } })],
            ["the session could not be kept", () => door.setSession.mockResolvedValue({ error: { message: "busy" } })],
        ])("keeps the shop and waits for the mailed link, as before, when %s", async (_why, breakIt) => {
            breakIt();
            const res = await POST(request(base));
            expect(res.status).toBe(201);
            const body = await res.json();
            expect(body).toMatchObject({ success: true, signed_in: false, mail_sent: true });
            expect(body.wait_ticket).toMatch(/.{16,}/);
            expect(reportOrderError).toHaveBeenCalledWith(expect.any(Error), { operation: "signup-open-shop" });
        });

        it("tells the waiting page to mail the link itself when none went out from here", async () => {
            door.resend.mockResolvedValue({ error: { message: "smtp is down" } });
            door.open.mockResolvedValue({ data: null, error: { message: "no such function" } });
            expect(await (await POST(request(base))).json()).toMatchObject({ signed_in: false, mail_sent: false });
        });

        it("signs nobody in when there is no shop", async () => {
            tenantResults.push({ data: null, error: { message: "timeout" } });
            const res = await POST(request(base));
            expect(res.status).toBe(500);
            expect(door.deleteUser).toHaveBeenCalledWith("user-1");
            expect(door.steps).toEqual([]);
        });

        it("refuses a form sent from another page, such as a store's, before anything is made", async () => {
            const res = await POST(request(base, { origin: "https://noor.usefermi.com" }));
            expect(res.status).toBe(403);
            expect(createUser).not.toHaveBeenCalled();
            expect(door.steps).toEqual([]);
        });
    });

    it("saves which terms the owner agreed to and when, only for the version the page shows", async () => {
        await POST(request({ ...base, terms_version: TERMS_VERSION }));
        expect(createUser.mock.calls[0][0].app_metadata.terms).toEqual({ version: TERMS_VERSION, accepted_at: expect.any(String) });
        await POST(request({ ...base, terms_version: "2020-01-01" }));
        await POST(request(base));
        expect(createUser.mock.calls[1][0].app_metadata).not.toHaveProperty("terms");
        expect(createUser.mock.calls[2][0].app_metadata).not.toHaveProperty("terms");
    });

    it("refuses a malformed body with 400 and creates nothing", async () => {
        for (const body of [{ ...base, email: 42 }, { ...base, email: "not-an-email" }, { ...base, password: "short" }, { ...base, business_name: "  " }]) {
            const res = await POST(request(body));
            expect(res.status).toBe(400);
        }
        expect(createUser).not.toHaveBeenCalled();
    });

    it("names a password Supabase refuses, with its reasons, so the form can say why under the field", async () => {
        createUser.mockResolvedValue({
            data: { user: null },
            error: new AuthWeakPasswordError("Password is known to be weak and easy to guess", 422, ["pwned"]),
        });
        const res = await POST(request(base));
        expect(res.status).toBe(422);
        expect(await res.json()).toMatchObject({ code: "weak_password", reasons: ["pwned"] });
        expect(tableInserts).toHaveLength(0);
    });

    it("names an email that already has an account", async () => {
        createUser.mockResolvedValue({
            data: { user: null },
            error: new AuthApiError("A user with this email address has already been registered", 422, "email_exists"),
        });
        const res = await POST(request(base));
        expect(res.status).toBe(409);
        expect(await res.json()).toMatchObject({ code: "email_taken" });
    });

    it("names the field a malformed body is about, so the form can point at it", async () => {
        const res = await POST(request({ ...base, password: "short" }));
        expect(res.status).toBe(400);
        expect(await res.json()).toMatchObject({ code: "invalid", field: "password" });
    });

    it("normalises the email before creating the account", async () => {
        await POST(request({ ...base, email: "  A@B.Co " }));
        expect(createUser).toHaveBeenCalledWith(expect.objectContaining({ email: "a@b.co" }));
    });

    it("picks the next slug when a concurrent sign-up took the same one", async () => {
        tenantResults.push({ data: null, error: { code: "23505", message: "duplicate key" } });
        const res = await POST(request(base));
        expect(res.status).toBe(201);
        const slugsTried = tableInserts.filter((i) => i.table === "tenants").map((i) => i.row.slug);
        expect(slugsTried).toEqual(["shop", "shop-1"]);
    });

    it("starts the subscription at the store's real trial end when the one-trial check already ended it (Fermi B5)", async () => {
        const endedAt = "2026-11-16T10:40:00.000Z";
        tenantResults.push({ data: { id: "tenant-1", slug: "shop" }, error: null });
        tenantResults.push({ data: { trial_ends_at: endedAt }, error: null });
        const res = await POST(request({ ...base, contact_phone: "07701234567" }));
        expect(res.status).toBe(201);
        const sub = tableInserts.find((i) => i.table === "subscriptions");
        expect(sub?.row.current_period_end).toBe(endedAt);
        expect((await res.json()).trial_ends_at).toBe(endedAt);
    });

    it("saves what the store sells and starts it on the first trade's words and attribute sets (B10)", async () => {
        const res = await POST(request({ ...base, business_types: ["perfume", "clothing", "perfume"] }));
        expect(res.status).toBe(201);
        const tenant = tableInserts.find((i) => i.table === "tenants")?.row as {
            business_types: string[];
            store_config_v2: { template: { pack_id: string } };
        };
        expect(tenant.business_types).toEqual(["perfume", "clothing"]);
        expect(tenant.store_config_v2.template.pack_id).toBe("perfume");
        const attributes = tableUpserts.find((u) => u.table === "product_attribute_defs")?.rows as { key: string; tenant_id: string }[];
        expect(attributes.map((a) => a.key)).toEqual(["size_chart", "material", "fit"]);
        expect(attributes.every((a) => a.tenant_id === "tenant-1")).toBe(true);
    });

    it("lets a starter attribute that leaves out a column take its default, not NULL (SCHENIDERS-2V)", async () => {
        // size_chart sets is_filterable, material and fit leave it out: sent as
        // one batch, a left-out key must not become NULL on a NOT NULL column.
        const res = await POST(request({ ...base, business_types: ["clothing"] }));
        expect(res.status).toBe(201);
        const upsert = tableUpserts.find((u) => u.table === "product_attribute_defs");
        expect(upsert?.options).toMatchObject({ onConflict: "tenant_id,key", ignoreDuplicates: true, defaultToNull: false });
    });

    it("keeps the door the shop came in by: the first tagged link, Meta's landing click, or direct", async () => {
        const first = encodeURIComponent(JSON.stringify({ channel: "tiktok", source: "tiktok", ttclid: "x" }));
        await POST(request(base, { "x-forwarded-for": "203.0.113.9", cookie: `fermi_first=${first}` }));
        expect(tableInserts.find((i) => i.table === "tenants")?.row).toMatchObject({ signup_source: "ad", signup_detail: "tiktok" });

        tableInserts.length = 0;
        await POST(request(base, { "x-forwarded-for": "203.0.113.10", cookie: "_fbc=fb.1.123.abc" }));
        expect(tableInserts.find((i) => i.table === "tenants")?.row).toMatchObject({ signup_source: "ad", signup_detail: "facebook" });

        tableInserts.length = 0;
        await POST(request(base, { "x-forwarded-for": "203.0.113.11", cookie: "fermi_first=garbage" }));
        expect(tableInserts.find((i) => i.table === "tenants")?.row).toMatchObject({ signup_source: "direct", signup_detail: null });
    });

    it.each([[], ...BUSINESS_TYPE_IDS.map((id) => [id])])("makes the categories the new store's home tiles open (%s)", async (...types) => {
        const res = await POST(request({ ...base, business_types: types }));
        expect(res.status).toBe(201);
        const upsert = tableUpserts.find((u) => u.table === "categories");
        const rows = upsert?.rows as { slug: string; tenant_id: string; is_visible: boolean }[];
        expect(rows.every((c) => c.tenant_id === "tenant-1" && c.is_visible)).toBe(true);
        // Already there: left as it is.
        expect(upsert?.options).toEqual({ onConflict: "tenant_id,slug", ignoreDuplicates: true });

        const config = JSON.stringify(tableInserts.find((i) => i.table === "tenants")?.row.store_config_v2);
        const linked = [...config.matchAll(/"\/categories\/([^"/?#]+)"/g)].map((m) => m[1]);
        expect(linked.length).toBeGreaterThan(0);
        expect(rows.map((c) => c.slug)).toEqual(expect.arrayContaining(linked));
    });

    it("keeps the store when its categories could not be saved, and reports it", async () => {
        tableErrors.set("categories", { message: "timeout" });
        const res = await POST(request(base));
        expect(res.status).toBe(201);
        expect((await res.json()).setup_errors).toEqual(["categories: timeout"]);
        expect(reportOrderError).toHaveBeenCalledWith(expect.any(Error), { operation: "signup-starter-categories", tenantId: "tenant-1" });
    });

    it("marks and reports a half-made shop, with a marker the database has", async () => {
        tableErrors.set("subscriptions", { message: "timeout" });
        tenantResults.push({ data: { id: "tenant-1", slug: "shop", metadata: { kept: 1 } }, error: null });
        const res = await POST(request(base));
        expect(res.status).toBe(201);
        expect(await res.json()).toMatchObject({ partial_failure: true });
        const [update] = tableUpdates;
        // The status enum has no "incomplete": that update was refused, unread.
        expect(update.row).not.toHaveProperty("status");
        expect(update.row.metadata).toMatchObject({ kept: 1, signup_incomplete: { error: "subscription: timeout" } });
        expect(reportOrderError).toHaveBeenCalledWith(expect.any(Error), { operation: "signup-setup-incomplete", tenantId: "tenant-1" });
    });

    it("reports when the mark itself could not be saved", async () => {
        tableErrors.set("wallet", { message: "timeout" });
        tableErrors.set("tenants", { message: "read only" });
        const res = await POST(request(base));
        expect((await res.json()).setup_errors).toEqual(["wallet: timeout", "tenants.metadata: read only"]);
        expect(reportOrderError).toHaveBeenCalledWith(expect.any(Error), { operation: "signup-mark-incomplete", tenantId: "tenant-1" });
    });

    it("refuses a trade that is not on the list", async () => {
        const res = await POST(request({ ...base, business_types: ["weapons"] }));
        expect(res.status).toBe(400);
        expect(createUser).not.toHaveBeenCalled();
    });

    it("a sign-up page from before the question still works and starts neutral", async () => {
        const res = await POST(request(base));
        expect(res.status).toBe(201);
        const tenant = tableInserts.find((i) => i.table === "tenants")?.row as { business_types: string[] };
        expect(tenant.business_types).toEqual([]);
        expect(tableUpserts.some((u) => u.table === "product_attribute_defs")).toBe(false);
    });

    it("publishes a designed default store so the new subdomain is never blank", async () => {
        const res = await POST(request({ ...base, contact_phone: "07701234567" }));
        expect(res.status).toBe(201);
        const tenant = tableInserts.find((i) => i.table === "tenants")?.row as {
            config_version: number;
            store_config_v2: { schema_version: number; template: { source: string }; pages: { page_id: string; sections: unknown[] }[]; brand_kit: { identity: { name: string } } };
        };
        expect(tenant.config_version).toBe(2);
        expect(tenant.store_config_v2.schema_version).toBe(2);
        expect(tenant.store_config_v2.template.source).toBe("signup");
        expect(tenant.store_config_v2.brand_kit.identity.name).toBe("Shop");
        const home = tenant.store_config_v2.pages.find((p) => p.page_id === "home");
        expect(home?.sections.length).toBeGreaterThan(0);
    });

    it("opens the store on the address the merchant chose (B11)", async () => {
        const res = await POST(request({ ...base, slug: " Noor-Beauty " }));
        expect(res.status).toBe(201);
        expect(slugFree).toHaveBeenCalledWith("noor-beauty");
        expect(slugs).not.toHaveBeenCalled();
        const tenant = tableInserts.find((i) => i.table === "tenants");
        expect(tenant?.row.slug).toBe("noor-beauty");
    });

    it("refuses a chosen address that is taken, with a free one to suggest, and creates nothing (B11)", async () => {
        slugFree.mockResolvedValue(false);
        const res = await POST(request({ ...base, slug: "noor" }));
        expect(res.status).toBe(409);
        expect(await res.json()).toMatchObject({ code: "slug_taken", suggestion: "noor-2" });
        expect(createUser).not.toHaveBeenCalled();
        expect(tableInserts).toHaveLength(0);
    });

    it("refuses a chosen address that is badly formed or poses as the platform, and creates nothing (B11)", async () => {
        for (const slug of ["no", "noor--x", "admin", "usefermi-shop"]) {
            const res = await POST(request({ ...base, slug }));
            expect(res.status).toBe(422);
            expect((await res.json()).code).toBe("slug_invalid");
        }
        expect(createUser).not.toHaveBeenCalled();
    });

    it("never swaps a chosen address for another when a concurrent sign-up took it first (B11)", async () => {
        tenantResults.push({ data: null, error: { code: "23505", message: "duplicate key" } });
        const res = await POST(request({ ...base, slug: "noor" }));
        expect(res.status).toBe(409);
        expect((await res.json()).code).toBe("slug_taken");
        const slugsTried = tableInserts.filter((i) => i.table === "tenants").map((i) => i.row.slug);
        expect(slugsTried).toEqual(["noor"]);
    });

    describe("the owner's WhatsApp number, proven by a code (B11)", () => {
        const PROOF = "c0000000-0000-4000-8000-000000000002";

        it("while the switch is off, saves the number in its plain form and checks no code", async () => {
            const res = await POST(request({ ...base, contact_phone: "0770 123 4567" }));
            expect(res.status).toBe(201);
            const tenant = tableInserts.find((i) => i.table === "tenants");
            expect(tenant?.row).toMatchObject({ contact_phone: "07701234567", contact_phone_verified_at: null });
            expect(phoneCode.spend).not.toHaveBeenCalled();
            expect(phoneCode.later).toHaveLength(0);
        });

        it("takes a number typed in Arabic or Persian digits and saves it in 0-9", async () => {
            for (const typed of ["٠٧٧٠١٢٣٤٥٦٧", "۰۷۷۰ ۱۲۳ ۴۵۶۷", "+٩٦٤ ٧٧٠ ١٢٣ ٤٥٦٧"]) {
                tableInserts.length = 0;
                const res = await POST(request({ ...base, contact_phone: typed }));
                expect(res.status).toBe(201);
                const tenant = tableInserts.find((i) => i.table === "tenants");
                expect(tenant?.row.contact_phone).toBe("07701234567");
            }
        });

        it("refuses a number that is not an Iraqi mobile, on the phone field, before making anything", async () => {
            const res = await POST(request({ ...base, contact_phone: "12345" }));
            expect(res.status).toBe(400);
            expect(await res.json()).toMatchObject({ code: "invalid", field: "contact_phone" });
            expect(createUser).not.toHaveBeenCalled();
        });

        it("saves no number when the field was left empty", async () => {
            const res = await POST(request({ ...base, contact_phone: "  " }));
            expect(res.status).toBe(201);
            const tenant = tableInserts.find((i) => i.table === "tenants");
            expect(tenant?.row.contact_phone).toBeNull();
        });

        it("while it is on, makes no account without a proven number", async () => {
            phoneCode.settings = { phone_code: true, welcome: false, welcome_video_url: null };
            for (const body of [{ ...base }, { ...base, contact_phone: "07701234567" }, { ...base, phone_proof: PROOF }]) {
                const res = await POST(request(body));
                expect(res.status).toBe(422);
                expect((await res.json()).code).toBe("phone_unverified");
            }
            phoneCode.spend.mockResolvedValue(false);
            const res = await POST(request({ ...base, contact_phone: "07701234567", phone_proof: PROOF }));
            expect(res.status).toBe(422);
            expect(createUser).not.toHaveBeenCalled();
        });

        it("spends the proof for the number in its plain form, and stores it as proven", async () => {
            phoneCode.settings = { phone_code: true, welcome: false, welcome_video_url: null };
            const res = await POST(request({ ...base, contact_phone: "+964 770 123 4567", phone_proof: PROOF }));
            expect(res.status).toBe(201);
            expect(phoneCode.spend).toHaveBeenCalledWith(expect.anything(), PROOF, "07701234567");
            const tenant = tableInserts.find((i) => i.table === "tenants");
            expect(tenant?.row.contact_phone).toBe("07701234567");
            expect(typeof tenant?.row.contact_phone_verified_at).toBe("string");
            expect(phoneCode.link).toHaveBeenCalledWith(expect.anything(), PROOF, "tenant-1");
            expect(phoneCode.release).not.toHaveBeenCalled();
            expect(phoneCode.later).toHaveLength(0);
        });

        it("gives the proof back when the store is not made", async () => {
            phoneCode.settings = { phone_code: true, welcome: false, welcome_video_url: null };
            tenantResults.push({ data: null, error: { code: "XX000", message: "boom" } });
            const res = await POST(request({ ...base, contact_phone: "07701234567", phone_proof: PROOF }));
            expect(res.status).toBe(500);
            expect(phoneCode.release).toHaveBeenCalledWith(expect.anything(), PROOF);
        });

        it("sends the welcome with the store link and the video after answering, when switched on", async () => {
            phoneCode.settings = { phone_code: true, welcome: true, welcome_video_url: "https://youtu.be/abc" };
            const res = await POST(request({ ...base, contact_phone: "07701234567", phone_proof: PROOF }));
            expect(res.status).toBe(201);
            expect(phoneCode.welcome).not.toHaveBeenCalled();
            expect(phoneCode.later).toHaveLength(1);
            await phoneCode.later[0]();
            expect(phoneCode.welcome).toHaveBeenCalledWith(expect.anything(), {
                proof: PROOF,
                tenantId: "tenant-1",
                phone: "07701234567",
                businessName: "Shop",
                storeUrl: "https://shop.scheniders.com",
                videoUrl: "https://youtu.be/abc",
            });
        });
    });
    describe("the page left open on the computer (confirm link opened on the phone)", () => {
        it("keeps only the ticket's hash on the new account and hands the page the ticket", async () => {
            const res = await POST(request(base));
            expect(res.status).toBe(201);
            const body = await res.json();
            expect(typeof body.wait_ticket).toBe("string");
            const meta = createUser.mock.calls[0][0].app_metadata as { signup_wait: string };
            expect(meta.signup_wait).toMatch(/^[0-9a-f]{64}$/);
            expect(meta.signup_wait).not.toContain(body.wait_ticket);
            expect(signupWaitTicketMatches(body.wait_ticket, meta.signup_wait)).toBe(true);
        });
    });

    describe("a weak password (accepted, with a reminder a week on)", () => {
        const DAY_MS = 24 * 60 * 60 * 1000;

        it("makes the store and asks for a stronger password in a week", async () => {
            const res = await POST(request({ ...base, password: "layla2024" }));
            expect(res.status).toBe(201);
            const reminder = tableUpserts.find((u) => u.table === "password_reminders");
            const rows = reminder?.rows as { user_id: string; remind_at: string };
            expect(rows.user_id).toBe("user-1");
            const inDays = (Date.parse(rows.remind_at) - Date.now()) / DAY_MS;
            expect(inDays).toBeGreaterThan(6.9);
            expect(inDays).toBeLessThanOrEqual(7);
        });

        it("sets no reminder for a password that is not weak", async () => {
            const res = await POST(request({ ...base, password: "Layla2024!" }));
            expect(res.status).toBe(201);
            expect(tableUpserts.find((u) => u.table === "password_reminders")).toBeUndefined();
        });
    });

    it("marks the visit that gave a number as ended in this shop, after the answer, and does not fail over it", async () => {
        const visit = "0b2d2f2e-7c1a-4d1e-9a55-0f6d5c1b2a3e";
        expect((await POST(request(base))).status).toBe(201);
        expect(phoneCode.later).toEqual([]);
        tableErrors.set("signup_starts", { message: "busy" });
        expect((await POST(request({ ...base, start_id: visit }))).status).toBe(201);
        expect(tableUpdates.filter(({ table: name }) => name === "signup_starts")).toEqual([]);
        for (const task of phoneCode.later) await task();
        expect(tableUpdates.filter(({ table: name }) => name === "signup_starts")).toEqual([
            { table: "signup_starts", row: { finished_at: expect.any(String), tenant_id: "tenant-1" } },
        ]);
        expect(reportOrderError).toHaveBeenCalledWith(new Error("Sign-up start not finished: busy"), { operation: "signup-start-finish" });
    });
});
