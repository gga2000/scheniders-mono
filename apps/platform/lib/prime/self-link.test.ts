import { describe, expect, it, vi } from "vitest";
import { fakeServiceClient, type FakeCall, type FakeResult } from "@/lib/testing/fake-service-client";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";
import { PrimeApiError, type PrimeClient, type PrimeMerchantAccount, type PrimeMerchantShop } from "./client";
import { randomBytes } from "node:crypto";
import {
    checkPrimeLinkRequest,
    createPrimeMerchantForRequest,
    findPrimeMerchant,
    primeAccountProven,
    primeCodePhone,
    recheckPrimeLinkRequests,
    type PrimeLinkRequestRow,
} from "./self-link";
import { sealPrimePassword } from "./login-seal";

type ServiceDb = ReturnType<typeof createSupabaseServiceClient>;

const TENANT = "11111111-1111-4111-8111-111111111111";
const IDS = { id: "req-1", tenant_id: TENANT, prime_phone: "07701234567" };
/** A request whose code proved the account 07701234567 (D-01). */
const REQUEST: PrimeLinkRequestRow = { ...IDS, kind: "existing", code_verified_login: "07701234567" };
/** The same request before any code came back right. */
const UNPROVED: PrimeLinkRequestRow = { ...REQUEST, code_verified_login: null };
const CODES_ON = { value: { phone_code: true, welcome: false, welcome_video_url: null } };

function prime(merchants: PrimeMerchantAccount[] | Error, shops: PrimeMerchantShop[] = []) {
    const client = {
        merchants: vi.fn(async () => {
            if (merchants instanceof Error) throw merchants;
            return merchants;
        }),
        merchantShops: vi.fn(async () => shops),
    };
    return { client: client as unknown as PrimeClient, ...client };
}

function db(
    options: { taken?: boolean; link?: FakeResult; codes?: boolean; locked?: boolean; respond?: (call: FakeCall) => FakeResult } = {},
) {
    // The console's signup code switch, which Prime codes share (admin_settings "signup_whatsapp").
    const settings = (call: FakeCall): FakeResult | null =>
        call.table === "admin_settings" ? { data: options.codes ? CODES_ON : null } : null;
    const fake = fakeServiceClient((call) => settings(call) ?? options.respond?.(call) ?? {}, {
        rpc: (name) => {
            if (name === "prime_account_taken") return { data: options.taken ?? false };
            if (name === "link_prime_request") return options.link ?? { data: { success: true } };
            if (name === "prime_link_code_locked_for") return { data: options.locked ?? false };
            return {};
        },
    });
    return { ...fake, db: fake.client as unknown as ServiceDb };
}

// The last write to the request: what the check left on it.
const saved = (calls: FakeCall[]) => [...calls].reverse().find((c) => c.table === "prime_link_requests" && c.op === "update")?.payload as Record<string, unknown>;

describe("findPrimeMerchant", () => {
    const list = [
        { loginId: "aa10002000", phone1: "07701234567", active: true },
        { loginId: "07701234567", phone1: "07800000000", active: true },
        { loginId: "bb", phone1: "07709999999", active: true },
        { loginId: "cc", phone1: "07709999999", active: true },
        { loginId: "07711111111", active: false },
    ];

    it("a login match wins over a phone match", () => {
        expect(findPrimeMerchant(list, "+9647701234567")?.loginId).toBe("07701234567");
    });

    it("finds an account by its phone when the login is a name", () => {
        expect(findPrimeMerchant(list.slice(0, 1), "07701234567")?.loginId).toBe("aa10002000");
    });

    it("picks nobody when one phone sits on two accounts, or the account is inactive", () => {
        expect(findPrimeMerchant(list, "07709999999")).toBeNull();
        expect(findPrimeMerchant(list, "07711111111")).toBeNull();
        expect(findPrimeMerchant(list, "07722222222")).toBeNull();
    });
});

describe("checkPrimeLinkRequest", () => {
    it("one shop, an account nobody else uses: links at once", async () => {
        const p = prime([{ loginId: "07701234567", name: "متجر سارة", active: true }], [{ id: 5510, name: "Main", active: true }]);
        const d = db();
        expect(await checkPrimeLinkRequest(d.db, p.client, REQUEST)).toEqual({ outcome: "connected" });
        expect(p.merchantShops).toHaveBeenCalledWith("07701234567");
        expect(saved(d.calls)).toMatchObject({
            outcome: null,
            prime_login_id: "07701234567",
            prime_name: "متجر سارة",
            prime_shop_id: 5510,
            prime_shops: [{ id: 5510, name: "Main" }],
        });
        expect(d.rpcCalls).toEqual([
            { name: "prime_account_taken", args: { _tenant_id: TENANT, _login: "07701234567" } },
            { name: "link_prime_request", args: { _request_id: "req-1", _shop_id: null } },
        ]);
    });

    it("Prime has not linked the account to us: waits as not_linked, nothing linked", async () => {
        const d = db();
        expect(await checkPrimeLinkRequest(d.db, prime([]).client, REQUEST)).toEqual({ outcome: "not_linked" });
        expect(saved(d.calls)).toMatchObject({ outcome: "not_linked", prime_login_id: null, prime_shops: null });
        expect(d.rpcCalls).toEqual([]);
    });

    it("an account another store uses waits for our team, and its shops are not shown", async () => {
        const p = prime([{ loginId: "07701234567", active: true }], [{ id: 1, name: "A" }, { id: 2, name: "B" }]);
        const d = db({ taken: true });
        expect(await checkPrimeLinkRequest(d.db, p.client, REQUEST)).toEqual({ outcome: "shared_account" });
        expect(saved(d.calls)).toMatchObject({ outcome: "shared_account", prime_login_id: "07701234567" });
        expect(d.rpcCalls.map((c) => c.name)).toEqual(["prime_account_taken"]);
    });

    it("several active shops: the store picks one", async () => {
        const p = prime(
            [{ loginId: "07701234567", active: true }],
            [{ id: 1, name: "Main" }, { id: 2, name: " " }, { id: 3, name: "Closed", active: false }],
        );
        const d = db();
        expect(await checkPrimeLinkRequest(d.db, p.client, REQUEST)).toEqual({
            outcome: "choose_shop",
            shops: [{ id: 1, name: "Main" }, { id: 2, name: "2" }],
        });
        expect(saved(d.calls)).toMatchObject({ outcome: "choose_shop", prime_shop_id: null });
    });

    it("no active shop: waits as no_shop", async () => {
        const p = prime([{ loginId: "07701234567", active: true }], [{ id: 1, name: "Closed", active: false }]);
        expect(await checkPrimeLinkRequest(db().db, p.client, REQUEST)).toEqual({ outcome: "no_shop" });
    });

    it("Prime not answering is an outcome, kept for the next try", async () => {
        const d = db();
        const p = prime(new PrimeApiError("down", 503));
        expect(await checkPrimeLinkRequest(d.db, p.client, REQUEST)).toEqual({ outcome: "prime_down" });
        expect(saved(d.calls)).toEqual({ outcome: "prime_down", checked_at: expect.any(String) });
    });

    it("a store that took the account a moment ago turns the link into a wait", async () => {
        const p = prime([{ loginId: "07701234567", active: true }], [{ id: 5510, name: "Main" }]);
        const d = db({ link: { data: { success: false, error: "shared_account" } } });
        expect(await checkPrimeLinkRequest(d.db, p.client, REQUEST)).toEqual({ outcome: "shared_account" });
    });

    it("only an open request is written", async () => {
        const d = db();
        await checkPrimeLinkRequest(d.db, prime([]).client, REQUEST);
        const write = d.calls.find((c) => c.op === "update");
        expect(write?.filters).toEqual(
            expect.arrayContaining([
                { method: "eq", args: ["id", "req-1"] },
                { method: "is", args: ["linked_at", null] },
            ]),
        );
    });
});

describe("recheckPrimeLinkRequests", () => {
    it("reads Prime's merchant list once per run, and one failure does not stop the rest", async () => {
        const rows = [
            REQUEST,
            { ...REQUEST, id: "req-2", prime_phone: "07800000000", code_verified_login: "07800000000" },
            { ...REQUEST, id: "req-3", prime_phone: "07811111111" },
        ];
        const p = prime([{ loginId: "07800000000", active: true }], [{ id: 9, name: "Main" }]);
        let writes = 0;
        const d = db({
            respond: (call) => {
                if (call.op === "select" && call.table === "prime_link_requests") return { data: rows };
                writes += 1;
                // The second write (req-2's) fails.
                return writes === 2 ? { error: { message: "boom" } } : {};
            },
        });
        const report = vi.fn();
        const outcome = await recheckPrimeLinkRequests(d.db, p.client, Date.parse("2026-11-16T12:00:00Z"), report);
        expect(outcome).toEqual({ checked: 2, connected: 0, failed: 1 });
        expect(report).toHaveBeenCalledWith(expect.any(Error), "req-2");
        expect(p.merchants).toHaveBeenCalledTimes(1);
        const read = d.calls[0];
        expect(read?.filters).toEqual(
            expect.arrayContaining([
                { method: "is", args: ["linked_at", null] },
                { method: "or", args: ["outcome.is.null,outcome.in.(not_linked,no_shop,prime_down,needs_review,code_locked)"] },
                { method: "or", args: ["checked_at.is.null,checked_at.lt.2026-11-16T11:50:00.000Z"] },
            ]),
        );
    });
});

describe("recheckPrimeLinkRequests and the code (D-01)", () => {
    const listed = () => prime([{ loginId: "07701234567", phone1: "07709998888", active: true }], [{ id: 5510, name: "Main" }]);
    const run = (d: ReturnType<typeof db>, p: ReturnType<typeof prime>) =>
        recheckPrimeLinkRequests(d.db, p.client, Date.parse("2026-11-29T12:00:00Z"), vi.fn());
    const rowsDb = (rows: unknown[], codes: boolean) =>
        db({ codes, respond: (call) => (call.op === "select" && call.table === "prime_link_requests" ? { data: rows } : {}) });

    it("never links an existing account nobody proved: it waits for the store's code, and the cron sends none", async () => {
        const p = listed();
        const d = rowsDb([UNPROVED], true);
        expect(await run(d, p)).toEqual({ checked: 1, connected: 0, failed: 0 });
        expect(saved(d.calls)).toMatchObject({ outcome: "needs_code", code_phone: "07709998888", prime_login_id: "07701234567" });
        expect(d.rpcCalls.map((c) => c.name)).not.toContain("link_prime_request");
        expect(d.calls.some((c) => c.table === "prime_link_codes")).toBe(false);
    });

    it("with WhatsApp codes off it waits for our team, and is looked at again later", async () => {
        const p = listed();
        const d = rowsDb([UNPROVED], false);
        expect(await run(d, p)).toEqual({ checked: 1, connected: 0, failed: 0 });
        expect(saved(d.calls)).toMatchObject({ outcome: "needs_review", code_phone: "07709998888" });
        expect(d.rpcCalls.map((c) => c.name)).not.toContain("link_prime_request");
    });

    it("a code_locked request goes back to needs_code once the account's day has passed, still with no code sent", async () => {
        const p = listed();
        const d = rowsDb([UNPROVED], true);
        expect(await run(d, p)).toEqual({ checked: 1, connected: 0, failed: 0 });
        expect(d.rpcCalls).toContainEqual({ name: "prime_link_code_locked_for", args: { _login: "07701234567", _tenant_id: TENANT } });
        expect(saved(d.calls)).toMatchObject({ outcome: "needs_code" });
        expect(d.calls.some((c) => c.table === "prime_link_codes")).toBe(false);
    });

    it("links a request the store proved once Prime lists the account", async () => {
        const p = listed();
        const d = rowsDb([REQUEST], true);
        expect(await run(d, p)).toEqual({ checked: 1, connected: 1, failed: 0 });
        expect(d.rpcCalls.map((c) => c.name)).toContain("link_prime_request");
    });
});

describe("primeCodePhone and primeAccountProven", () => {
    it("the code goes to the phone on the account, or else to a login that is a mobile", () => {
        expect(primeCodePhone({ loginId: "aa10002000", phone1: "+964 770 999 8888", active: true })).toBe("07709998888");
        expect(primeCodePhone({ loginId: "07701234567", active: true })).toBe("07701234567");
        expect(primeCodePhone({ loginId: "07701234567", phone1: "not a phone", active: true })).toBe("07701234567");
        expect(primeCodePhone({ loginId: "aa10002000", active: true })).toBeNull();
        expect(primeCodePhone({ loginId: "aa10002000", phone1: "1234", active: true })).toBeNull();
    });

    it("a proof counts only for the very account it was for", () => {
        expect(primeAccountProven("+9647701234567", "07701234567")).toBe(true);
        expect(primeAccountProven(" AA10002000", "aa10002000")).toBe(true);
        expect(primeAccountProven("07701234567", "07801234567")).toBe(false);
        expect(primeAccountProven(null, "07701234567")).toBe(false);
    });
});

describe("checkPrimeLinkRequest before the code (D-01)", () => {
    const one = (merchant: PrimeMerchantAccount) => prime([merchant], [{ id: 5510, name: "Main", active: true }]);

    it("knowing the phone is not enough: the account waits for the code, keeps where it goes, and nothing links", async () => {
        const d = db({ codes: true });
        const p = one({ loginId: "aa10002000", phone1: "07709998888", active: true });
        expect(await checkPrimeLinkRequest(d.db, p.client, { ...UNPROVED, prime_phone: "07709998888" })).toEqual({ outcome: "needs_code" });
        expect(saved(d.calls)).toMatchObject({
            outcome: "needs_code",
            code_phone: "07709998888",
            prime_login_id: "aa10002000",
            prime_shop_id: 5510,
        });
        expect(d.rpcCalls.map((c) => c.name)).toEqual(["prime_account_taken", "prime_link_code_locked_for"]);
    });

    it("an account with no mobile on it waits for our team", async () => {
        const d = db({ codes: true });
        const p = one({ loginId: "aa10002000", active: true });
        expect(await checkPrimeLinkRequest(d.db, p.client, { ...UNPROVED, prime_phone: "aa10002000" })).toEqual({ outcome: "needs_review" });
        expect(saved(d.calls)).toMatchObject({ outcome: "needs_review", code_phone: null });
        expect(d.calls.some((c) => c.table === "admin_settings")).toBe(false);
    });

    it("WhatsApp codes off: waits for our team", async () => {
        const d = db({ codes: false });
        expect(await checkPrimeLinkRequest(d.db, one({ loginId: "07701234567", active: true }).client, UNPROVED)).toEqual({ outcome: "needs_review" });
        expect(saved(d.calls)).toMatchObject({ outcome: "needs_review", code_phone: "07701234567" });
    });

    it("a proof of another account does not count", async () => {
        const d = db({ codes: true });
        const p = one({ loginId: "07701234567", active: true });
        expect(await checkPrimeLinkRequest(d.db, p.client, { ...UNPROVED, code_verified_login: "07801234567" })).toEqual({ outcome: "needs_code" });
        expect(d.rpcCalls.map((c) => c.name)).not.toContain("link_prime_request");
    });

    it("an account another store uses still goes to our team, with no code", async () => {
        const d = db({ codes: true, taken: true });
        expect(await checkPrimeLinkRequest(d.db, one({ loginId: "07701234567", active: true }).client, UNPROVED)).toEqual({ outcome: "shared_account" });
        expect(d.calls.some((c) => c.table === "admin_settings")).toBe(false);
    });

    it("an unproved account another store uses keeps the phone on it, so the console shows the number staff phone", async () => {
        const d = db({ codes: true, taken: true });
        const p = one({ loginId: "aa10002000", phone1: "07709998888", active: true });
        expect(await checkPrimeLinkRequest(d.db, p.client, { ...UNPROVED, prime_phone: "07709998888" })).toEqual({ outcome: "shared_account" });
        expect(saved(d.calls)).toMatchObject({ outcome: "shared_account", prime_login_id: "aa10002000", code_phone: "07709998888" });
    });

    it("an unproved account another store uses, with no mobile on it, says so (code_phone null)", async () => {
        const d = db({ taken: true });
        const p = one({ loginId: "aa10002000", active: true });
        expect(await checkPrimeLinkRequest(d.db, p.client, { ...UNPROVED, prime_phone: "aa10002000" })).toEqual({ outcome: "shared_account" });
        expect(saved(d.calls)).toMatchObject({ outcome: "shared_account", code_phone: null });
    });

    it("a proved request keeps the phone its code went to: the check leaves code_phone alone", async () => {
        const d = db({ taken: true });
        const p = one({ loginId: "07701234567", phone1: "07709998888", active: true });
        expect(await checkPrimeLinkRequest(d.db, p.client, REQUEST)).toEqual({ outcome: "shared_account" });
        expect(saved(d.calls)).not.toHaveProperty("code_phone");
    });

    it("an account with no active shop waits as no_shop first, keeping the phone on it", async () => {
        const d = db({ codes: true });
        const p = prime([{ loginId: "07701234567", active: true }], [{ id: 1, name: "Closed", active: false }]);
        expect(await checkPrimeLinkRequest(d.db, p.client, UNPROVED)).toEqual({ outcome: "no_shop" });
        expect(saved(d.calls)).toMatchObject({ outcome: "no_shop", code_phone: "07701234567" });
    });

    it("the database refusing an unproved link is a wait for the code, not an error", async () => {
        const d = db({ link: { data: { success: false, error: "needs_code" } } });
        expect(await checkPrimeLinkRequest(d.db, one({ loginId: "07701234567", active: true }).client, REQUEST)).toEqual({ outcome: "needs_code" });
    });

    it("an account our create call made needs no code", async () => {
        const d = db();
        const p = one({ loginId: "sara_shop", active: true });
        expect(await checkPrimeLinkRequest(d.db, p.client, { ...IDS, kind: "new", new_login_id: "sara_shop" })).toEqual({ outcome: "connected" });
    });

    it("a store locked out of the account's codes (its own ten wrong in a day, or thirty on the account) waits as code_locked, never needs_review", async () => {
        const d = db({ codes: true, locked: true });
        expect(await checkPrimeLinkRequest(d.db, one({ loginId: "07701234567", active: true }).client, UNPROVED)).toEqual({ outcome: "code_locked" });
        expect(d.rpcCalls).toContainEqual({ name: "prime_link_code_locked_for", args: { _login: "07701234567", _tenant_id: TENANT } });
        expect(saved(d.calls)).toMatchObject({ outcome: "code_locked" });
    });

    it("a locked account stays code_locked even when no code could reach it, so support cannot approve it", async () => {
        const d = db({ codes: false, locked: true });
        const p = one({ loginId: "aa10002000", active: true });
        expect(await checkPrimeLinkRequest(d.db, p.client, { ...UNPROVED, prime_phone: "aa10002000" })).toEqual({ outcome: "code_locked" });
        expect(saved(d.calls)).toMatchObject({ outcome: "code_locked" });
    });

    it("an account that is not locked lets a code go", async () => {
        const d = db({ codes: true, locked: false });
        expect(await checkPrimeLinkRequest(d.db, one({ loginId: "07701234567", active: true }).client, UNPROVED)).toEqual({ outcome: "needs_code" });
    });

    it("an account we made is found by its login only, never by a phone that matches the login we chose", async () => {
        // The new login is shaped like someone's phone; Prime does not list our merchant yet,
        // but lists another merchant whose phone is that number.
        const d = db();
        const p = one({ loginId: "victim_shop", phone1: "07709998888", active: true });
        expect(await checkPrimeLinkRequest(d.db, p.client, { ...IDS, kind: "new", new_login_id: "07709998888" })).toEqual({ outcome: "not_linked" });
        expect(p.merchantShops).not.toHaveBeenCalled();
        expect(d.rpcCalls.map((c) => c.name)).not.toContain("link_prime_request");
        expect(saved(d.calls)).toMatchObject({ outcome: "not_linked", prime_login_id: null });
    });
});

describe("createPrimeMerchantForRequest", () => {
    const KEY = randomBytes(32);
    const NEW = { ...IDS, new_name: "متجر سارة", new_state: "BGD", new_login_id: "sara_shop", new_shop_name: "متجر سارة", create_sent_at: null };
    const RESENT = { ...NEW, create_sent_at: "2026-11-29T10:00:00.000Z" };
    const savedLogin = { login_id: "sara_shop", password_sealed: sealPrimePassword("pass-1234", TENANT, KEY) };

    function newPrime(options: { listedAfter?: boolean; listedOnRetry?: boolean; create?: Error } = {}) {
        let created = false;
        let reads = 0;
        const client = {
            merchants: vi.fn(async () => {
                reads += 1;
                const listed = created || options.listedAfter || (options.listedOnRetry && reads > 1);
                return listed ? [{ loginId: "sara_shop", active: true }] : [];
            }),
            merchantShops: vi.fn(async () => [{ id: 7001, name: "متجر سارة", active: true }]),
            createMerchant: vi.fn(async () => {
                if (options.create) throw options.create;
                created = true;
                return "sara_shop";
            }),
        };
        return { client: client as unknown as PrimeClient, ...client };
    }
    const newDb = () => db({ respond: (call) => (call.table === "prime_saved_logins" ? { data: savedLogin } : {}) });

    it("creates the account with the saved password, then links the store", async () => {
        const p = newPrime();
        const d = newDb();
        expect(await createPrimeMerchantForRequest(d.db, p.client, NEW, KEY)).toEqual({ outcome: "connected" });
        expect(p.createMerchant).toHaveBeenCalledWith({
            name: "متجر سارة",
            loginId: "sara_shop",
            password: "pass-1234",
            phone: "07701234567",
            state: "BGD",
            shopName: "متجر سارة",
        });
        expect(d.rpcCalls.map((c) => c.name)).toContain("link_prime_request");
    });

    it("marks the create as sent before calling Prime", async () => {
        const p = newPrime();
        const d = newDb();
        await createPrimeMerchantForRequest(d.db, p.client, NEW, KEY);
        const mark = d.calls.find((c) => c.table === "prime_link_requests" && c.op === "update");
        expect(mark?.payload).toEqual({ create_sent_at: expect.any(String) });
        expect(mark?.filters).toEqual(expect.arrayContaining([{ method: "is", args: ["linked_at", null] }]));
    });

    it("an account Prime lists after our create was sent (answer lost) is linked, not created twice", async () => {
        const p = newPrime({ listedAfter: true });
        expect(await createPrimeMerchantForRequest(newDb().db, p.client, RESENT, KEY)).toEqual({ outcome: "connected" });
        expect(p.createMerchant).not.toHaveBeenCalled();
    });

    it("a login Prime already lists before we sent anything is someone else's: waits on the store, never linked", async () => {
        const p = newPrime({ listedAfter: true });
        const d = newDb();
        expect(await createPrimeMerchantForRequest(d.db, p.client, NEW, KEY)).toEqual({ outcome: "login_taken" });
        expect(saved(d.calls)).toMatchObject({ outcome: "login_taken" });
        expect(p.createMerchant).not.toHaveBeenCalled();
        expect(p.merchantShops).not.toHaveBeenCalled();
        expect(d.rpcCalls.map((c) => c.name)).not.toContain("link_prime_request");
    });

    it("Prime refusing a login someone took a moment ago is login_taken, even though Prime now lists it", async () => {
        const p = newPrime({ listedOnRetry: true, create: new PrimeApiError("Login id already used", 422, 1006) });
        const d = newDb();
        expect(await createPrimeMerchantForRequest(d.db, p.client, NEW, KEY)).toEqual({ outcome: "login_taken" });
        expect(d.rpcCalls.map((c) => c.name)).not.toContain("link_prime_request");
    });

    it("Prime refusing the login after our earlier lost create links our account", async () => {
        const p = newPrime({ listedOnRetry: true, create: new PrimeApiError("Login id already used", 422, 1006) });
        const d = newDb();
        expect(await createPrimeMerchantForRequest(d.db, p.client, RESENT, KEY)).toEqual({ outcome: "connected" });
        expect(d.rpcCalls.map((c) => c.name)).toContain("link_prime_request");
    });

    it("a login Prime refuses as taken waits on the store", async () => {
        const p = newPrime({ create: new PrimeApiError("Login id already used", 422, 1006) });
        const d = newDb();
        expect(await createPrimeMerchantForRequest(d.db, p.client, NEW, KEY)).toEqual({ outcome: "login_taken" });
        expect(saved(d.calls)).toMatchObject({ outcome: "login_taken" });
    });

    it("a login refused as taken after our earlier create, not listed yet, keeps the create marked: that create may be ours", async () => {
        const p = newPrime({ create: new PrimeApiError("Login id already used", 422, 1006) });
        const d = newDb();
        expect(await createPrimeMerchantForRequest(d.db, p.client, RESENT, KEY)).toEqual({ outcome: "login_taken" });
        expect(p.merchants).toHaveBeenCalledTimes(2);
        expect(saved(d.calls)).toEqual({ outcome: "login_taken", checked_at: expect.any(String) });
        const cleared = d.calls.some(
            (c) => c.table === "prime_link_requests" && c.op === "update" && (c.payload as Record<string, unknown>).create_sent_at === null,
        );
        expect(cleared).toBe(false);
    });

    it("any other refusal waits on our team and is reported, and forgets that a create was sent", async () => {
        const p = newPrime({ create: new PrimeApiError("Phone number is blank", 400, 8034) });
        const d = newDb();
        await expect(createPrimeMerchantForRequest(d.db, p.client, NEW, KEY)).rejects.toThrow("Phone number is blank");
        // Nothing was created: a login Prime lists after our team approves again is not ours.
        expect(saved(d.calls)).toEqual({ outcome: "create_failed", create_sent_at: null, checked_at: expect.any(String) });
    });

    it("a phone-shaped login Prime lists late is not swapped for another account with that phone", async () => {
        const client = {
            merchants: vi.fn(async () => [{ loginId: "victim_shop", phone1: "07709998888", active: true }]),
            merchantShops: vi.fn(async () => [{ id: 7001, name: "Victim", active: true }]),
            createMerchant: vi.fn(async () => "07709998888"),
        };
        const d = db({ respond: (call) => (call.table === "prime_saved_logins" ? { data: { ...savedLogin, login_id: "07709998888" } } : {}) });
        const request = { ...NEW, new_login_id: "07709998888" };
        expect(await createPrimeMerchantForRequest(d.db, client as unknown as PrimeClient, request, KEY)).toEqual({ outcome: "not_linked" });
        expect(client.merchantShops).not.toHaveBeenCalled();
        expect(d.rpcCalls.map((c) => c.name)).not.toContain("link_prime_request");
    });

    it("Prime down waits for the next run", async () => {
        const p = newPrime({ create: new PrimeApiError("Bad gateway", 502) });
        const d = newDb();
        expect(await createPrimeMerchantForRequest(d.db, p.client, NEW, KEY)).toEqual({ outcome: "prime_down" });
    });

    it("never creates without the sealing key", async () => {
        const p = newPrime();
        await expect(createPrimeMerchantForRequest(newDb().db, p.client, NEW, null)).rejects.toThrow("PRIME_LOGIN_KEY");
        expect(p.createMerchant).not.toHaveBeenCalled();
    });
});
