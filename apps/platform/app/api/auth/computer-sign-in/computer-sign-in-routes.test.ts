import { beforeEach, describe, expect, it, vi } from "vitest";

// Two fake tables. By default each query records its calls and resolves to
// the next queued result, in the order the route runs its queries. With
// `live.on`, queries run against one stored row instead, applying their
// filters the way PostgREST would, so a test can follow one code from the
// computer to the phone and back.
type Call = [method: string, ...args: unknown[]];
type Row = Record<string, unknown>;
const queries: Call[][] = [];
const results: { data: unknown; error: unknown }[] = [];
const live = vi.hoisted(() => ({ on: false, row: null as Record<string, unknown> | null }));

function queuedTable() {
    const calls: Call[] = [];
    queries.push(calls);
    const done = () => Promise.resolve(results.shift() ?? { data: null, error: null });
    const chain: Record<string, (...args: unknown[]) => unknown> = {};
    for (const method of ["select", "insert", "update", "eq", "neq", "is", "not", "gt"]) {
        chain[method] = (...args: unknown[]) => {
            calls.push([method, ...args]);
            return chain;
        };
    }
    chain.maybeSingle = done;
    chain.single = done;
    return chain;
}

interface LiveChain {
    insert(values: Row): LiveChain;
    update(values: Row): LiveChain;
    select(list: string): LiveChain;
    eq(column: string, value: unknown): LiveChain;
    neq(column: string, value: unknown): LiveChain;
    is(column: string, value: null): LiveChain;
    not(column: string, op: "is", value: null): LiveChain;
    gt(column: string, value: string): LiveChain;
    single(): Promise<{ data: Row; error: null }>;
    maybeSingle(): Promise<{ data: Row | null; error: null }>;
}

function liveTable(): LiveChain {
    const filters: ((row: Row) => boolean)[] = [];
    let inserted: Row | null = null;
    let change: Row | null = null;
    let columns: string[] | null = null;
    const pick = (row: Row) => (columns ? Object.fromEntries(columns.map((c) => [c, row[c]])) : row);
    const time = (value: unknown) => (typeof value === "string" ? Date.parse(value) : Number.NaN);
    const where = (filter: (row: Row) => boolean): LiveChain => {
        filters.push(filter);
        return chain;
    };
    const chain: LiveChain = {
        insert: (values: Row) => {
            inserted = values;
            return chain;
        },
        update: (values: Row) => {
            change = values;
            return chain;
        },
        select: (list: string) => {
            columns = list.split(",").map((c) => c.trim());
            return chain;
        },
        eq: (column: string, value: unknown) => where((row) => row[column] === value),
        // SQL: a null column is never "not equal" to anything.
        neq: (column: string, value: unknown) => where((row) => row[column] !== null && row[column] !== value),
        is: (column: string, value: null) => where((row) => row[column] === value),
        not: (column: string, _op: "is", value: null) => where((row) => row[column] !== value),
        gt: (column: string, value: string) => where((row) => time(row[column]) > time(value)),
        single: () => {
            live.row = { ...blankRow(), ...inserted };
            return Promise.resolve({ data: pick(live.row), error: null });
        },
        maybeSingle: () => {
            const row = live.row;
            if (!row || !filters.every((f) => f(row))) return Promise.resolve({ data: null, error: null });
            if (change) Object.assign(row, change);
            return Promise.resolve({ data: pick(row), error: null });
        },
    };
    return chain;
}

const getUserById = vi.fn();
const generateLink = vi.fn();
const verifyOtp = vi.fn();
const planNotice = vi.fn();
const deliverNotice = vi.fn();
const reportOrderError = vi.fn();
const caller = vi.hoisted(() => ({ current: null as unknown }));
const later = vi.hoisted(() => [] as (() => unknown)[]);

vi.mock("@/lib/supabase-server", () => ({
    createSupabaseServiceClient: () => ({ from: () => (live.on ? liveTable() : queuedTable()), auth: { admin: { getUserById, generateLink } } }),
    createSupabaseServerClient: () => Promise.resolve({ auth: { verifyOtp } }),
}));
vi.mock("@/lib/rate-limit", () => ({
    consumeRateLimit: () => Promise.resolve({ allowed: true, remaining: 9, resetAt: null, retryAfterSeconds: 0 }),
    rateLimitHeaders: () => ({ "Retry-After": "60" }),
}));
vi.mock("@/lib/order-telemetry", () => ({ reportOrderError: (...args: unknown[]) => reportOrderError(...args) }));
vi.mock("@/lib/auth/require-request-caller", () => ({ requireRequestCaller: () => Promise.resolve(caller.current) }));
vi.mock("@/lib/computer-sign-in-notice", () => ({
    planComputerSignInNotice: (...args: unknown[]) => planNotice(...args),
    deliverComputerSignInNotice: (...args: unknown[]) => deliverNotice(...args),
}));
vi.mock("next/server", async (importOriginal) => ({
    ...(await importOriginal<typeof import("next/server")>()),
    after: (task: () => unknown) => later.push(task),
}));

import { NextRequest, NextResponse } from "next/server";
import { SIGN_IN_ANSWER_MARGIN_MS, SIGN_IN_CODE_LIFE_MS } from "@/lib/computer-sign-in";
import { drawMatchNumbers } from "@/lib/computer-sign-in-server";
import { newSecretTicket, secretTicketMatches } from "@/lib/secret-ticket";
import { POST as create } from "./route";
import { POST as wait } from "./wait/route";
import { GET as look, POST as reply } from "./[id]/route";

const ID = "7f3c9a2e-4b1d-4e8a-9c55-2d6b1a0e8f41";
const USER = "a0000000-0000-4000-8000-000000000001";
const { ticket, hash } = newSecretTicket();
const params = { params: Promise.resolve({ id: ID }) };
const WINDOWS_CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function post(path: string, body: unknown, headers: Record<string, string> = {}) {
    return new NextRequest(`https://app.test${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.9", origin: "https://app.test", "sec-fetch-site": "same-origin", ...headers },
        body: JSON.stringify(body),
    });
}

const lookRequest = () => new NextRequest(`https://app.test/api/auth/computer-sign-in/${ID}`);

function blankRow(): Row {
    return {
        id: ID,
        secret_hash: hash,
        created_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + 60_000).toISOString(),
        browser: "",
        os: "",
        country: null,
        city: null,
        match_number: null,
        match_choices: null,
        approved_user_id: null,
        approved_at: null,
        declined_at: null,
        decline_reason: null,
        answered_number: null,
        used_at: null,
    };
}

function row(fields: Row = {}) {
    return { ...blankRow(), browser: "Chrome", os: "Windows", country: "IQ", city: "Baghdad", match_choices: [12, 47, 85], ...fields };
}

const PLANNED = { tenantId: "t1", phone: "07701234567", bodyValues: ["بغداد", "4:21 العصر"] };

const approved = () => row({ approved_user_id: USER, approved_at: new Date(Date.now() - 1000).toISOString() });

beforeEach(() => {
    vi.clearAllMocks();
    queries.length = 0;
    results.length = 0;
    later.length = 0;
    live.on = false;
    live.row = null;
    caller.current = { ok: true, userId: USER, tenantId: "t1", role: "admin", platformAdmin: false, readOnly: false };
    getUserById.mockResolvedValue({ data: { user: { id: USER, email: "owner@shop.test" } }, error: null });
    generateLink.mockResolvedValue({ data: { properties: { hashed_token: "hashed" } }, error: null });
    verifyOtp.mockResolvedValue({ data: {}, error: null });
    planNotice.mockResolvedValue(PLANNED);
    deliverNotice.mockResolvedValue(undefined);
});

describe("drawMatchNumbers", () => {
    it("draws three different 2-digit choices, smallest first, one of them the computer's", () => {
        const seen = new Map<number, number>();
        for (let i = 0; i < 600; i++) {
            const { number, choices } = drawMatchNumbers();
            expect(choices).toHaveLength(3);
            expect(new Set(choices).size).toBe(3);
            expect([...choices].sort((a, b) => a - b)).toEqual(choices);
            for (const choice of choices) expect(choice >= 10 && choice <= 99).toBe(true);
            const at = choices.indexOf(number);
            expect(at).toBeGreaterThanOrEqual(0);
            seen.set(at, (seen.get(at) ?? 0) + 1);
        }
        // The computer's number lands first, second and third: its place says nothing.
        expect([...seen.keys()].sort()).toEqual([0, 1, 2]);
        for (const count of seen.values()) expect(count).toBeGreaterThan(100);
    });
});

describe("POST /api/auth/computer-sign-in", () => {
    it("keeps only the secret's hash, and names the computer, its country and its city", async () => {
        results.push({ data: { id: ID }, error: null });
        const res = await create(
            post("/api/auth/computer-sign-in", { touch: false }, { "user-agent": WINDOWS_CHROME, "x-vercel-ip-country": "iq", "x-vercel-ip-city": "Baghdad" }),
        );
        const body = await res.json();
        expect(body.data.id).toBe(ID);
        const [, inserted] = queries[0].find(([method]) => method === "insert") as [string, Row];
        expect(inserted).toMatchObject({ browser: "Chrome", os: "Windows", country: "IQ", city: "Baghdad" });
        expect(inserted.secret_hash).not.toBe(body.data.secret);
        expect(secretTicketMatches(body.data.secret, String(inserted.secret_hash))).toBe(true);
        expect(Date.parse(String(inserted.expires_at)) - Date.now()).toBeLessThanOrEqual(SIGN_IN_CODE_LIFE_MS);
    });

    it("gives the computer its number, and keeps it with two other choices, smallest first", async () => {
        results.push({ data: { id: ID }, error: null });
        const body = await (await create(post("/api/auth/computer-sign-in", {}))).json();
        const [, inserted] = queries[0].find(([method]) => method === "insert") as [string, Row];
        const choices = inserted.match_choices as number[];
        expect(Number.isInteger(body.data.number)).toBe(true);
        expect(body.data.number).toBeGreaterThanOrEqual(10);
        expect(body.data.number).toBeLessThanOrEqual(99);
        expect(inserted.match_number).toBe(body.data.number);
        expect(choices).toHaveLength(3);
        expect(new Set(choices).size).toBe(3);
        expect(choices).toContain(body.data.number);
        expect([...choices].sort((a, b) => a - b)).toEqual(choices);
        for (const choice of choices) expect(choice >= 10 && choice <= 99).toBe(true);
    });

    it("decodes the city header, and drops a country or city that does not read", async () => {
        results.push({ data: { id: ID }, error: null }, { data: { id: ID }, error: null });
        await create(post("/api/auth/computer-sign-in", {}, { "x-vercel-ip-country": "XX1", "x-vercel-ip-city": "S%C3%A3o%20Paulo" }));
        await create(post("/api/auth/computer-sign-in", {}, { "x-vercel-ip-city": "%E0%A4%A" }));
        const inserts = queries.map((calls) => (calls.find(([method]) => method === "insert") as [string, Row])[1]);
        expect(inserts[0]).toMatchObject({ country: null, city: "São Paulo" });
        expect(inserts[1].city).toBeNull();
    });
});

describe("POST /api/auth/computer-sign-in/wait", () => {
    it("answers nothing without the right secret", async () => {
        results.push({ data: approved(), error: null });
        const res = await wait(post("/api/auth/computer-sign-in/wait", { id: ID, secret: newSecretTicket().ticket }));
        expect(res.status).toBe(404);
        results.push({ data: null, error: null });
        expect((await wait(post("/api/auth/computer-sign-in/wait", { id: ID, secret: ticket }))).status).toBe(404);
        expect(generateLink).not.toHaveBeenCalled();
    });

    it("says waiting until the phone answers, and never reads the computer's number back", async () => {
        results.push({ data: row(), error: null });
        const res = await wait(post("/api/auth/computer-sign-in/wait", { id: ID, secret: ticket }));
        expect(await res.json()).toEqual({ success: true, data: { state: "waiting" } });
        expect(queries).toHaveLength(1);
        const [, columns] = queries[0].find(([method]) => method === "select") as [string, string];
        expect(columns).not.toContain("match_number");
    });

    it("after the phone's yes, spends the code once, signs the computer in, then sends the owner a notice", async () => {
        results.push({ data: approved(), error: null }, { data: { approved_user_id: USER }, error: null });
        const res = await wait(post("/api/auth/computer-sign-in/wait", { id: ID, secret: ticket }));
        expect(await res.json()).toEqual({ success: true, data: { state: "signed_in" } });
        const spend = queries[1];
        expect(spend).toContainEqual(["is", "used_at", null]);
        expect(spend).toContainEqual(["not", "approved_user_id", "is", null]);
        expect(generateLink).toHaveBeenCalledWith({ type: "magiclink", email: "owner@shop.test" });
        expect(verifyOtp).toHaveBeenCalledWith({ token_hash: "hashed", type: "magiclink" });

        // Who to tell was settled before the answer went out; only the send waits for after it.
        expect(planNotice).toHaveBeenCalledWith(expect.anything(), { userId: USER, city: "Baghdad", country: "IQ", at: expect.any(Date) });
        expect(deliverNotice).not.toHaveBeenCalled();
        expect(later).toHaveLength(1);
        await later[0]();
        expect(deliverNotice).toHaveBeenCalledWith(PLANNED);
    });

    it("no notice due (switch off, staff, no owner mobile) queues nothing", async () => {
        results.push({ data: approved(), error: null }, { data: { approved_user_id: USER }, error: null });
        planNotice.mockResolvedValue(null);
        const res = await wait(post("/api/auth/computer-sign-in/wait", { id: ID, secret: ticket }));
        expect(await res.json()).toEqual({ success: true, data: { state: "signed_in" } });
        expect(later).toHaveLength(0);
        expect(reportOrderError).not.toHaveBeenCalled();
    });

    it("a notice that cannot be planned or sent is reported and leaves the sign-in as it is", async () => {
        results.push({ data: approved(), error: null }, { data: { approved_user_id: USER }, error: null });
        planNotice.mockRejectedValue(new Error("shop not read"));
        const res = await wait(post("/api/auth/computer-sign-in/wait", { id: ID, secret: ticket }));
        expect(await res.json()).toEqual({ success: true, data: { state: "signed_in" } });
        expect(later).toHaveLength(0);
        expect(reportOrderError).toHaveBeenCalledWith(expect.objectContaining({ message: "shop not read" }), { operation: "computer-sign-in-notice" });

        results.push({ data: approved(), error: null }, { data: { approved_user_id: USER }, error: null });
        planNotice.mockResolvedValue(PLANNED);
        deliverNotice.mockRejectedValue(new Error("network down"));
        expect((await (await wait(post("/api/auth/computer-sign-in/wait", { id: ID, secret: ticket }))).json()).data.state).toBe("signed_in");
        await later[0]();
        expect(reportOrderError).toHaveBeenCalledWith(expect.objectContaining({ message: "network down" }), { operation: "computer-sign-in-notice", tenantId: "t1" });
    });

    it("a second ask that loses the spend gets no session and sends no notice", async () => {
        results.push({ data: approved(), error: null }, { data: null, error: null });
        const res = await wait(post("/api/auth/computer-sign-in/wait", { id: ID, secret: ticket }));
        expect(await res.json()).toEqual({ success: true, data: { state: "expired" } });
        expect(generateLink).not.toHaveBeenCalled();
        expect(verifyOtp).not.toHaveBeenCalled();
        expect(later).toHaveLength(0);
    });

    it("says failed when the token is refused, with no notice", async () => {
        results.push({ data: approved(), error: null }, { data: { approved_user_id: USER }, error: null });
        verifyOtp.mockResolvedValue({ data: {}, error: { message: "Token has expired" } });
        const res = await wait(post("/api/auth/computer-sign-in/wait", { id: ID, secret: ticket }));
        expect(await res.json()).toEqual({ success: true, data: { state: "failed" } });
        expect(later).toHaveLength(0);
    });

    it("says why a code was closed", async () => {
        const at = new Date().toISOString();
        results.push({ data: row({ declined_at: at, decline_reason: "wrong_number" }), error: null }, { data: row({ declined_at: at }), error: null });
        expect(await (await wait(post("/api/auth/computer-sign-in/wait", { id: ID, secret: ticket }))).json()).toEqual({
            success: true,
            data: { state: "declined", reason: "wrong_number" },
        });
        expect(await (await wait(post("/api/auth/computer-sign-in/wait", { id: ID, secret: ticket }))).json()).toEqual({
            success: true,
            data: { state: "declined", reason: "no" },
        });
    });
});

describe("/api/auth/computer-sign-in/<id> from the phone", () => {
    it("shows which computer asks and from where, with the three choices, and treats a code in its last seconds as gone", async () => {
        results.push({ data: row(), error: null });
        const res = await look(lookRequest(), params);
        expect((await res.json()).data).toMatchObject({ browser: "Chrome", os: "Windows", country: "IQ", city: "Baghdad", choices: [12, 47, 85], state: "waiting" });
        results.push({ data: row({ expires_at: new Date(Date.now() + SIGN_IN_ANSWER_MARGIN_MS - 1000).toISOString() }), error: null });
        const late = await look(lookRequest(), params);
        expect((await late.json()).data.state).toBe("expired");
    });

    it("a code made without a number cannot be answered", async () => {
        results.push({ data: row({ match_choices: null }), error: null });
        expect((await look(lookRequest(), params)).status).toBe(410);
    });

    it("a yes without a number, or with one that is not 2 digits, is refused before anything is written", async () => {
        expect((await reply(post(`/api/auth/computer-sign-in/${ID}`, { answer: "yes" }), params)).status).toBe(400);
        expect((await reply(post(`/api/auth/computer-sign-in/${ID}`, { answer: "yes", number: 100 }), params)).status).toBe(400);
        expect((await reply(post(`/api/auth/computer-sign-in/${ID}`, { answer: "yes", number: "47" }), params)).status).toBe(400);
        expect(queries).toHaveLength(0);
    });

    it("yes with the computer's number names the person on the code, only while it is unanswered and not about to run out", async () => {
        results.push({ data: { id: ID }, error: null });
        const before = Date.now();
        const res = await reply(post(`/api/auth/computer-sign-in/${ID}`, { answer: "yes", number: 47 }), params);
        expect(await res.json()).toEqual({ success: true, data: { answer: "yes" } });
        expect(queries).toHaveLength(1);
        const update = queries[0];
        expect(update[0]).toEqual(["update", { approved_user_id: USER, approved_at: expect.any(String), answered_number: 47 }]);
        expect(update).toContainEqual(["eq", "match_number", 47]);
        expect(update).toContainEqual(["is", "approved_at", null]);
        expect(update).toContainEqual(["is", "declined_at", null]);
        const [, , floor] = update.find(([method]) => method === "gt") as [string, string, string];
        expect(Date.parse(floor)).toBeGreaterThanOrEqual(before + SIGN_IN_ANSWER_MARGIN_MS);
    });

    it("yes with another number closes the open code as a wrong number", async () => {
        results.push({ data: null, error: null }, { data: { id: ID }, error: null });
        const res = await reply(post(`/api/auth/computer-sign-in/${ID}`, { answer: "yes", number: 12 }), params);
        expect(await res.json()).toEqual({ success: true, data: { answer: "wrong_number" } });
        const close = queries[1];
        expect(close[0]).toEqual(["update", { declined_at: expect.any(String), decline_reason: "wrong_number", answered_number: 12 }]);
        expect(close).toContainEqual(["neq", "match_number", 12]);
        expect(close).toContainEqual(["is", "approved_at", null]);
        expect(close).toContainEqual(["is", "declined_at", null]);
    });

    it("«مو آني» only marks the code declined", async () => {
        results.push({ data: { id: ID }, error: null });
        const res = await reply(post(`/api/auth/computer-sign-in/${ID}`, { answer: "no" }), params);
        expect(await res.json()).toEqual({ success: true, data: { answer: "no" } });
        const [, change] = queries[0][0] as [string, Row];
        expect(change).toEqual({ declined_at: expect.any(String), decline_reason: "no" });
    });

    it("a code already answered or gone is 410", async () => {
        results.push({ data: null, error: null }, { data: null, error: null });
        const res = await reply(post(`/api/auth/computer-sign-in/${ID}`, { answer: "yes", number: 47 }), params);
        expect(res.status).toBe(410);
    });

    it("a look-only support view cannot answer", async () => {
        caller.current = { ok: false, response: NextResponse.json({ success: false }, { status: 403 }) };
        const res = await reply(post(`/api/auth/computer-sign-in/${ID}`, { answer: "yes", number: 47 }), params);
        expect(res.status).toBe(403);
        expect(queries).toHaveLength(0);
    });
});

describe("one code, from the computer to the phone and back", () => {
    async function newCode(): Promise<{ number: number; secret: string }> {
        live.on = true;
        const res = await create(post("/api/auth/computer-sign-in", {}, { "user-agent": WINDOWS_CHROME, "x-vercel-ip-country": "IQ", "x-vercel-ip-city": "Baghdad" }));
        const { data } = await res.json();
        return { number: data.number, secret: data.secret };
    }
    const lookNow = async () => (await (await look(lookRequest(), params)).json()).data as Row;
    const pick = (number: number) => reply(post(`/api/auth/computer-sign-in/${ID}`, { answer: "yes", number }), params);

    it("the phone's look is the same whichever choice is the computer's", async () => {
        await newCode();
        const choices = live.row?.match_choices as number[];
        const looks: string[] = [];
        for (const right of choices) {
            if (live.row) live.row.match_number = right;
            const data = await lookNow();
            expect(Object.keys(data).sort()).toEqual(["browser", "choices", "city", "country", "created_at", "os", "state"]);
            looks.push(JSON.stringify(data));
        }
        expect(new Set(looks).size).toBe(1);
        expect(looks[0]).not.toMatch(/match_number|right|correct/);
    });

    it("a wrong number closes the code for good: the right one after it opens nothing", async () => {
        const { number, secret } = await newCode();
        const { choices } = await lookNow();
        const wrong = (choices as number[]).find((choice) => choice !== number) as number;

        expect(await (await pick(wrong)).json()).toEqual({ success: true, data: { answer: "wrong_number" } });
        expect(live.row).toMatchObject({ approved_user_id: null, approved_at: null, decline_reason: "wrong_number" });

        expect((await pick(number)).status).toBe(410);
        expect(live.row?.approved_at).toBeNull();

        const computer = await (await wait(post("/api/auth/computer-sign-in/wait", { id: ID, secret }))).json();
        expect(computer).toEqual({ success: true, data: { state: "declined", reason: "wrong_number" } });
        expect(generateLink).not.toHaveBeenCalled();
        expect(later).toHaveLength(0);
    });

    it("a code made before number match (no number) cannot be approved with any number", async () => {
        live.on = true;
        live.row = { ...blankRow(), browser: "Chrome", os: "Windows" };
        for (const number of [10, 47, 99]) expect((await pick(number)).status).toBe(410);
        expect(live.row).toMatchObject({ approved_at: null, approved_user_id: null, declined_at: null, answered_number: null });
    });

    it("the right number opens the computer once, then the owner is sent a notice", async () => {
        const { number, secret } = await newCode();
        expect(await (await pick(number)).json()).toEqual({ success: true, data: { answer: "yes" } });
        expect(live.row).toMatchObject({ approved_user_id: USER, declined_at: null, answered_number: number });

        const first = await (await wait(post("/api/auth/computer-sign-in/wait", { id: ID, secret }))).json();
        expect(first.data.state).toBe("signed_in");
        expect(planNotice).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ userId: USER, city: "Baghdad", country: "IQ" }));
        await Promise.all(later.map((task) => task()));
        expect(deliverNotice).toHaveBeenCalledTimes(1);

        const second = await (await wait(post("/api/auth/computer-sign-in/wait", { id: ID, secret }))).json();
        expect(second.data.state).toBe("used");
        expect(generateLink).toHaveBeenCalledTimes(1);
    });
});
