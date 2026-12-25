import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// F-087: the bot must refuse a user whose profile is deactivated
// (user_profiles.is_active = false) even while their tenant_members row is
// still 'active', both when linking (/start <code>) and before it creates an
// order. The service client is replaced by a small in-memory table fake.

type Row = Record<string, unknown>;

const state = vi.hoisted(() => ({
    tables: {} as Record<string, Row[]>,
    upserts: [] as { table: string; row: Row }[],
    updates: [] as { table: string; patch: Row; filters: [string, unknown][] }[],
    sent: [] as string[],
    edited: [] as string[],
    createOrder: vi.fn(),
    extract: vi.fn(),
    // consume_ai_budget, behind the real lib/gemini-budget.
    budget: vi.fn(),
    // take_screenshot_read / give_back_screenshot_read, behind the real lib/plan-allowance.
    allowance: vi.fn(),
    download: vi.fn(),
    failingTable: null as string | null,
    /** A table whose insert or upsert fails, with a database message the employee must never see. */
    failingWrite: null as string | null,
}));

type Answer = { data: Row[] | null; error: { message: string } | null };

class FakeQuery implements PromiseLike<Answer> {
    private filters: [string, unknown][] = [];
    private within: [string, unknown[]][] = [];
    private patch: Row | null = null;
    private writes = false;
    constructor(private readonly table: string) {}
    select() {
        return this;
    }
    eq(column: string, value: unknown) {
        this.filters.push([column, value]);
        return this;
    }
    in(column: string, values: unknown[]) {
        this.within.push([column, values]);
        return this;
    }
    or() {
        return this;
    }
    order() {
        return this;
    }
    limit() {
        return this;
    }
    /** Applied to the matching rows when the query is awaited, and recorded. */
    update(patch: Row) {
        this.patch = patch;
        return this;
    }
    insert(row: Row) {
        state.upserts.push({ table: this.table, row });
        this.writes = true;
        return this;
    }
    upsert(row: Row) {
        state.upserts.push({ table: this.table, row });
        this.writes = true;
        return this;
    }
    private rows(): Row[] {
        return (state.tables[this.table] ?? []).filter(
            (r) =>
                this.filters.every(([c, v]) => r[c] === v) &&
                this.within.every(([c, values]) => values.includes(r[c])),
        );
    }
    private settle(): Row[] {
        const rows = this.rows();
        if (this.patch) {
            state.updates.push({ table: this.table, patch: this.patch, filters: [...this.filters] });
            for (const row of rows) Object.assign(row, this.patch);
        }
        return rows;
    }
    async maybeSingle() {
        if (state.failingTable === this.table) return { data: null, error: { message: `${this.table} is down` } };
        return { data: this.settle()[0] ?? null, error: null };
    }
    then<T1 = Answer, T2 = never>(
        onfulfilled?: ((value: Answer) => T1 | PromiseLike<T1>) | null,
        onrejected?: ((reason: unknown) => T2 | PromiseLike<T2>) | null,
    ): PromiseLike<T1 | T2> {
        const answer: Answer = this.writes && state.failingWrite === this.table
            ? { data: null, error: { message: `duplicate key value violates unique constraint "${this.table}_pkey"` } }
            : { data: this.settle(), error: null };
        return Promise.resolve(answer).then(onfulfilled, onrejected);
    }
}

vi.mock("@/lib/supabase-server", () => ({
    createSupabaseServiceClient: () => ({
        from: (table: string) => new FakeQuery(table),
        rpc: (name: string, args: Row) =>
            name.endsWith("screenshot_read")
                ? Promise.resolve(state.allowance(name, args))
                : { single: async () => state.budget(name, args) },
    }),
}));

vi.mock("@/lib/telegram", () => ({
    sendMessage: async (_chatId: number, text: string) => {
        state.sent.push(text);
        return { message_id: 1 };
    },
    editMessageText: async (_chatId: number, _messageId: number, text: string) => {
        state.edited.push(text);
        return { message_id: 1 };
    },
    answerCallbackQuery: async () => undefined,
    downloadFile: (fileId: string) => state.download(fileId),
}));

vi.mock("@/lib/gemini-order-extractor", () => ({
    extractOrderFromImage: state.extract,
}));

vi.mock("@/lib/order-service", () => ({
    createOrderForTenant: state.createOrder,
}));

// member_has_permission: the role default unless a test switches it off.
const memberHasPermission = vi.hoisted(() => vi.fn(async (member: { role: string }) => member.role !== "viewer"));
vi.mock("@/lib/auth/member-has-permission", () => ({ memberHasPermission }));

const sentry = vi.hoisted(() => ({ captureMessage: vi.fn(), flush: vi.fn(async () => true) }));
vi.mock("@sentry/nextjs", async (importOriginal) => ({ ...(await importOriginal<object>()), ...sentry }));

import { POST } from "./route";
import { GeminiTicket } from "@/lib/gemini-budget";

const TENANT = "tenant-a";
const USER = "user-1";
const TG_USER = 4242;

function seed(isActive: boolean) {
    state.tables = {
        telegram_link_codes: [
            {
                code: "ABC123",
                tenant_id: TENANT,
                user_profile_id: USER,
                expires_at: new Date(Date.now() + 3_600_000).toISOString(),
                used_at: null,
            },
        ],
        tenant_members: [{ tenant_id: TENANT, user_id: USER, status: "active", role: "admin" }],
        user_profiles: [{ id: USER, is_active: isActive }],
        telegram_employee_link: [],
        telegram_pending_orders: [],
        products: [{ id: "p1", tenant_id: TENANT, name: "Perfume", price: 25000, is_archived: false }],
        tenants: [{ id: TENANT, status: "active", created_at: "2026-01-01T00:00:00Z" }],
    };
}

function linkTelegramUser() {
    state.tables.telegram_employee_link = [
        { telegram_user_id: TG_USER, tenant_id: TENANT, user_profile_id: USER },
    ];
    state.tables.telegram_pending_orders = [
        {
            id: 7,
            telegram_user_id: TG_USER,
            chat_id: 1,
            message_id: 1,
            user_profile_id: USER,
            tenant_id: TENANT,
            extracted: { customer_name: "C", phone: "07701234567", secondary_phone: "", city: "", address: "" },
            state: "awaiting_product",
        },
    ];
}

const SECRET = "tg-secret";

/** A chat screenshot sent to the bot. */
function photo() {
    return new NextRequest("http://x/api/telegram/webhook", {
        method: "POST",
        headers: { "x-telegram-bot-api-secret-token": SECRET },
        body: JSON.stringify({
            update_id: 1,
            message: {
                message_id: 10,
                from: { id: TG_USER },
                chat: { id: 1 },
                photo: [{ file_id: "f1", file_unique_id: "u1", width: 800, height: 1600 }],
            },
        }),
    });
}

/** What the reader got off the photo. */
function readOff(customer: { customer_name: string; phone: string; secondary_phone?: string }) {
    return {
        secondary_phone: "", city: "بغداد", address: "الكرادة", notes: "", payment: "", delivery: "", source: "", items: [],
        ...customer,
    };
}

/** The numbers of the order the employee is making. */
function pendingPhone(phone: string, secondary_phone = "") {
    const [pending] = state.tables.telegram_pending_orders;
    pending.extracted = { ...(pending.extracted as Row), phone, secondary_phone };
}

function update(text: string, token: string | null = SECRET) {
    return new NextRequest("http://x/api/telegram/webhook", {
        method: "POST",
        headers: token === null ? {} : { "x-telegram-bot-api-secret-token": token },
        body: JSON.stringify({
            update_id: 1,
            message: { message_id: 10, from: { id: TG_USER }, chat: { id: 1 }, text },
        }),
    });
}

beforeEach(() => {
    vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", SECRET);
    state.upserts = [];
    state.updates = [];
    state.sent = [];
    state.edited = [];
    state.extract.mockReset();
    state.failingTable = null;
    state.failingWrite = null;
    state.download.mockReset();
    state.download.mockResolvedValue({ buffer: Buffer.from(""), mimeType: "image/png" });
    state.budget.mockReset();
    state.budget.mockResolvedValue({ data: { allowed: true, refused: null, reset_at: "2026-11-30T12:00:00Z", never_paid: false, half_crossed: false }, error: null });
    state.allowance.mockReset();
    state.allowance.mockImplementation((name: string) =>
        name === "take_screenshot_read"
            ? { data: { allowed: true, used: 1, limit: null, month: "2026-12-01" }, error: null }
            : { data: null, error: null });
    state.createOrder.mockReset();
    state.createOrder.mockResolvedValue({ success: true, data: { id: "o1", order_id: "A-1" } });
});

describe("telegram webhook: secret", () => {
    it("refuses every update when no secret is configured", async () => {
        vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", "");
        seed(true);
        linkTelegramUser();
        const res = await POST(update("1"));
        expect(res.status).toBe(503);
        expect(state.createOrder).not.toHaveBeenCalled();
    });

    // R3-WH-01: anyone can post here, so a missing secret is a setup state:
    // logged once per instance, never a Sentry report (or a 2 s flush) per call.
    it("logs a missing secret once and reports nothing to Sentry, however often it is called", async () => {
        vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", "");
        vi.resetModules();
        const { POST: fresh } = await import("./route");
        const errors = vi.spyOn(console, "error").mockImplementation(() => {});
        sentry.captureMessage.mockClear();
        sentry.flush.mockClear();
        try {
            for (let i = 0; i < 3; i++) {
                const res = await fresh(update("1", null));
                expect(res.status).toBe(503);
                expect(await res.json()).toEqual({ error: "Endpoint is not configured." });
            }
            const said = errors.mock.calls.filter(([line]) => String(line).includes("TELEGRAM_WEBHOOK_SECRET is not set"));
            expect(said).toHaveLength(1);
        } finally {
            errors.mockRestore();
        }
        expect(sentry.captureMessage).not.toHaveBeenCalled();
        expect(sentry.flush).not.toHaveBeenCalled();
        expect(state.createOrder).not.toHaveBeenCalled();
    });

    it("refuses an update with a wrong or missing secret", async () => {
        seed(true);
        linkTelegramUser();
        expect((await POST(update("1", "nope"))).status).toBe(403);
        expect((await POST(update("1", null))).status).toBe(403);
        expect(state.createOrder).not.toHaveBeenCalled();
    });
});

describe("telegram webhook: deactivated profiles (F-087)", () => {
    it("refuses to link a code whose user profile is deactivated", async () => {
        seed(false);
        const res = await POST(update("/start abc123"));
        expect(res.status).toBe(200);
        expect(state.upserts.filter((u) => u.table === "telegram_employee_link")).toEqual([]);
        expect(state.sent.at(-1)).toContain("❌");
    });

    it("links a code whose user profile is active", async () => {
        seed(true);
        await POST(update("/start abc123"));
        expect(state.upserts.filter((u) => u.table === "telegram_employee_link")).toHaveLength(1);
        expect(state.sent.at(-1)).toContain("✅");
    });

    it("refuses to create an order for a linked user whose profile is deactivated", async () => {
        seed(false);
        linkTelegramUser();
        await POST(update("1"));
        expect(state.createOrder).not.toHaveBeenCalled();
        expect(state.sent.at(-1)).toContain("🚫");
    });

    it("creates the order for a linked user whose profile is active", async () => {
        seed(true);
        linkTelegramUser();
        await POST(update("1"));
        expect(state.createOrder).toHaveBeenCalledTimes(1);
        expect(state.createOrder.mock.calls[0][1]).toBe(TENANT);
        // The same photo answered twice is the same order.
        expect(state.createOrder.mock.calls[0][0].idempotency_key).toMatch(/^telegram:.+/);
    });
});

describe("telegram webhook: sizes and colours (B10)", () => {
    it("lists each size on its own line and records the size picked on the order", async () => {
        seed(true);
        state.tables.products.push({ id: "p2", tenant_id: TENANT, name: "قميص", price: 20000, is_archived: false });
        state.tables.product_variants = [
            { id: "v-m", product_id: "p2", tenant_id: TENANT, name: "M / أبيض", price: null },
            { id: "v-xl", product_id: "p2", tenant_id: TENANT, name: "XL / أبيض", price: 22000 },
            { id: "v-other-store", product_id: "p2", tenant_id: "tenant-b", name: "S", price: 1 },
        ];
        linkTelegramUser();
        // Catalog order: Perfume (1), قميص M (2), قميص XL (3).
        await POST(update("3 x 2"));
        expect(state.createOrder).toHaveBeenCalledTimes(1);
        const order = state.createOrder.mock.calls[0][0] as { items: Record<string, unknown>[]; price: number };
        expect(order.items[0]).toMatchObject({
            product_id: "p2",
            variant_id: "v-xl",
            variant_name: "XL / أبيض",
            name: "قميص",
            price: 22000,
            quantity: 2,
        });
        expect(order.price).toBe(44000);
        expect(state.sent.at(-1)).toContain("قميص (XL / أبيض)");
    });
});

describe("telegram webhook: /whoami", () => {
    it("names the store as its storefront does, not by its sign-up name", async () => {
        seed(true);
        linkTelegramUser();
        state.tables.user_profiles = [{ id: USER, is_active: true, display_name: "سارة", role: "admin" }];
        state.tables.tenants = [{ id: TENANT, business_name: "lm", identity_name: "بيت <الحقائب> & هدايا" }];
        await POST(update("/whoami"));
        expect(state.sent.at(-1)).toContain("بمتجر <b>بيت &lt;الحقائب&gt; &amp; هدايا</b>");
    });

    it("falls back to the sign-up name when the live store has none", async () => {
        seed(true);
        linkTelegramUser();
        state.tables.tenants = [{ id: TENANT, business_name: "lm", identity_name: null }];
        await POST(update("/whoami"));
        expect(state.sent.at(-1)).toContain("بمتجر <b>lm</b>");
    });
});

describe("telegram webhook: orders.create", () => {
    it("refuses a linked member whose orders.create the store switched off", async () => {
        seed(true);
        linkTelegramUser();
        memberHasPermission.mockResolvedValueOnce(false);
        await POST(update("1"));
        expect(memberHasPermission).toHaveBeenCalledWith(
            { userId: USER, tenantId: TENANT, role: "admin" },
            "orders.create",
        );
        expect(state.createOrder).not.toHaveBeenCalled();
        expect(state.sent.at(-1)).toContain("🚫");
    });
});

/** Audit C-02: the Telegram photo reader had no meter at all; it now spends from the Gemini budget too. */
describe("telegram webhook: Gemini budget", () => {
    it("counts the photo read against the employee's store and pays Gemini with the ticket it got", async () => {
        seed(true);
        linkTelegramUser();
        state.extract.mockResolvedValueOnce(readOff({ customer_name: "زينب علي", phone: "07700000003" }));
        await POST(photo());
        expect(state.budget.mock.calls).toEqual([
            ["consume_ai_budget", { _budget: "gemini", _tenant: TENANT, _store_cap: 1_000, _never_paid_store_cap: 100, _never_paid_cap: 2_500, _platform_cap: 5_000, _window_seconds: 86_400 }],
        ]);
        const [ticket, buffer, mimeType] = state.extract.mock.calls[0] as unknown[];
        expect(ticket).toBeInstanceOf(GeminiTicket);
        expect([buffer, mimeType]).toEqual([expect.any(Buffer), "image/png"]);
        expect(state.edited.at(-1)).toContain("<b>الاسم:</b> زينب علي");
    });

    it("charges a store on trial in its first day against the trial share", async () => {
        seed(true);
        linkTelegramUser();
        state.tables.tenants = [{ id: TENANT, status: "trial", created_at: new Date(Date.now() - 3_600_000).toISOString() }];
        await POST(photo());
        expect(state.budget).toHaveBeenCalledWith("consume_ai_budget", expect.objectContaining({ _budget: "gemini", _tenant: TENANT, _store_cap: 100, _never_paid_store_cap: 100 }));
    });

    it("refuses the read, spending nothing, when the store's age cannot be read", async () => {
        seed(true);
        linkTelegramUser();
        state.failingTable = "tenants";
        const logged = vi.spyOn(console, "error").mockImplementation(() => {});
        await POST(photo());
        expect(state.budget).not.toHaveBeenCalled();
        expect(state.extract).not.toHaveBeenCalled();
        expect(state.edited.at(-1)).toBe("ما كدرنا نقرا الصورة هسه. جرّب مرة ثانية بعد دقيقة.");
        expect(String(logged.mock.calls[0]?.[0])).toContain("tenants is down");
        logged.mockRestore();
    });

    it("tells the employee and does not read the photo when the budget refuses", async () => {
        seed(true);
        linkTelegramUser();
        const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
        const logged = vi.spyOn(console, "error").mockImplementation(() => {});
        state.budget.mockResolvedValueOnce({ data: { allowed: false, refused: "store", reset_at: "2026-11-30T12:00:00Z", never_paid: false }, error: null });
        await POST(photo());
        expect(state.extract).not.toHaveBeenCalled();
        expect(state.edited.at(-1)).toContain("متجرك خلّص قراءات الذكاء الاصطناعي لليوم");

        state.budget.mockResolvedValueOnce({ data: null, error: { message: "down" } });
        await POST(photo());
        expect(state.extract).not.toHaveBeenCalled();
        expect(state.edited.at(-1)).toBe("ما كدرنا نقرا الصورة هسه. جرّب مرة ثانية بعد دقيقة.");
        warned.mockRestore();
        logged.mockRestore();
    });
});

/** Plans phase 2, round 5: Start reads 10 chat photos a month, in the app and in the bot alike. */
describe("telegram webhook: Start's photo reads", () => {
    it("says the month's photos are used up, with the numbers, and reads nothing", async () => {
        seed(true);
        linkTelegramUser();
        state.allowance.mockReturnValueOnce({ data: { allowed: false, used: 10, limit: 10, month: "2026-12-01" }, error: null });
        await POST(photo());
        expect(state.budget).not.toHaveBeenCalled();
        expect(state.extract).not.toHaveBeenCalled();
        expect(state.edited.at(-1)).toBe("خلصت قراءات الصور لهالشهر (10 من 10). باقة الفريق تقرا الصور بلا حد، وهسه تكدر تسوّي الطلب من التطبيق.");
    });

    it("counts a photo the bot read for the employee's store", async () => {
        seed(true);
        linkTelegramUser();
        state.extract.mockResolvedValueOnce(readOff({ customer_name: "زينب علي", phone: "07700000003" }));
        await POST(photo());
        expect(state.allowance.mock.calls).toEqual([["take_screenshot_read", { p_tenant_id: TENANT }]]);
    });

    it("gives the photo back when the AI day refuses it or the read fails", async () => {
        seed(true);
        linkTelegramUser();
        const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
        const logged = vi.spyOn(console, "error").mockImplementation(() => {});
        state.budget.mockResolvedValueOnce({ data: { allowed: false, refused: "store", reset_at: "2026-11-30T12:00:00Z", never_paid: false }, error: null });
        await POST(photo());
        expect(state.allowance).toHaveBeenLastCalledWith("give_back_screenshot_read", { p_tenant_id: TENANT, p_month: "2026-12-01" });

        state.allowance.mockClear();
        state.extract.mockRejectedValueOnce(new Error("All Gemini models failed."));
        await POST(photo());
        expect(state.allowance).toHaveBeenLastCalledWith("give_back_screenshot_read", { p_tenant_id: TENANT, p_month: "2026-12-01" });
        warned.mockRestore();
        logged.mockRestore();
    });
});

/**
 * A3b: the bot reads the photo with the same reader as New Order. A phone
 * that is not an Iraqi mobile (07700000003 read as 0770000003) is shown with
 * what is wrong with it, and no order is made with it until the employee
 * sends the right number.
 */
describe("telegram webhook: the customer's phone", () => {
    it("shows what is wrong with a phone read off the photo and asks for the right one", async () => {
        seed(true);
        linkTelegramUser();
        state.extract.mockResolvedValueOnce(readOff({ customer_name: "زينب علي", phone: "0770000003" }));
        await POST(photo());
        const summary = state.edited.at(-1) ?? "";
        expect(summary).toContain("<b>الموبايل:</b> 0770000003");
        expect(summary).toContain("⚠️ الرقم ناقص رقم واحد، تأكد منه وصلّحه");
        expect(summary).toContain("دز رقم الزبون الصحيح، مثل <code>07701234567</code>، وبعدين اختار المنتج.");
    });

    it("says nothing more for a phone read off the photo that is a mobile", async () => {
        seed(true);
        linkTelegramUser();
        state.extract.mockResolvedValueOnce(readOff({ customer_name: "زينب علي", phone: "07700000003" }));
        await POST(photo());
        const summary = state.edited.at(-1) ?? "";
        expect(summary).toContain("<b>الموبايل:</b> 07700000003");
        expect(summary).not.toContain("⚠️");
        expect(summary).not.toContain("دز رقم الزبون الصحيح");
    });

    it("makes no order while the phone is not a mobile, and says why", async () => {
        seed(true);
        linkTelegramUser();
        pendingPhone("0770000003");
        await POST(update("1"));
        expect(state.createOrder).not.toHaveBeenCalled();
        expect(state.sent.at(-1)).toContain("الرقم ناقص رقم واحد، تأكد منه وصلّحه");
        expect(state.sent.at(-1)).toContain("<code>07701234567</code>");
    });

    it("says what is wrong with a second number under it, without asking for another phone", async () => {
        seed(true);
        linkTelegramUser();
        state.extract.mockResolvedValueOnce(readOff({ customer_name: "زينب علي", phone: "07700000003", secondary_phone: "077012345678" }));
        await POST(photo());
        const summary = state.edited.at(-1) ?? "";
        expect(summary).toContain("<b>موبايل ثاني:</b> 077012345678\n⚠️ الرقم بيه رقم زايد، تأكد منه وصلّحه");
        expect(summary).not.toContain("دز رقم الزبون الصحيح");
    });

    it("makes the order when only the second number is not a mobile, as New Order does", async () => {
        seed(true);
        linkTelegramUser();
        pendingPhone("07700000003", "077012345678");
        await POST(update("1"));
        expect(state.createOrder).toHaveBeenCalledTimes(1);
        expect(state.createOrder.mock.calls[0][0]).toMatchObject({ phone: "07700000003", secondary_phone: "077012345678" });
    });

    it("makes no order without a phone", async () => {
        seed(true);
        linkTelegramUser();
        pendingPhone("");
        await POST(update("1"));
        expect(state.createOrder).not.toHaveBeenCalled();
        expect(state.sent.at(-1)).toContain("ما لكينا رقم الزبون بالصورة");
    });

    it("takes a reply that is a mobile as the customer's number, then makes the order with it", async () => {
        seed(true);
        linkTelegramUser();
        pendingPhone("0770000003");
        await POST(update("٠٧٧٠ ٠٠٠ ٠٠٠٣"));
        expect(state.createOrder).not.toHaveBeenCalled();
        const saved = state.updates.find((u) => u.table === "telegram_pending_orders");
        expect(saved?.patch).toEqual({ extracted: expect.objectContaining({ customer_name: "C", phone: "07700000003" }) });
        // Only this store's row of this order.
        expect(saved?.filters).toEqual([["id", 7], ["tenant_id", TENANT]]);
        expect(state.sent.at(-1)).toContain("✅ انحفظ رقم الزبون.");
        expect(state.sent.at(-1)).toContain("<b>الموبايل:</b> 07700000003");
        expect(state.sent.at(-1)).not.toContain("⚠️");

        await POST(update("1"));
        expect(state.createOrder).toHaveBeenCalledTimes(1);
        expect(state.createOrder.mock.calls[0][0]).toMatchObject({ phone: "07700000003", customer_name: "C" });
    });
});

/**
 * Audit N-05 (C-07's sibling): the bot used to send the raw error into the
 * employee's chat: Google's text with the model names, database messages.
 * Each failure now sends a fixed line; the detail goes to the server log.
 */
describe("telegram webhook: failures say a fixed line", () => {
    const LEAKS = /gemini|models failed|API key|duplicate key|constraint|telegram file|relation/i;

    function quietly() {
        const logged = vi.spyOn(console, "error").mockImplementation(() => {});
        const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
        return {
            logs: () => [...logged.mock.calls, ...warned.mock.calls].map((call) => call.map(String).join(" ")).join("\n"),
            restore: () => {
                logged.mockRestore();
                warned.mockRestore();
            },
        };
    }

    it("when the photo cannot be downloaded", async () => {
        seed(true);
        linkTelegramUser();
        const log = quietly();
        state.download.mockRejectedValueOnce(new Error("telegram file f1: 404 Not Found"));
        await POST(photo());
        expect(state.edited.at(-1)).toBe("❌ ما كدرنا ننزّل الصورة. دزها مرة ثانية.");
        expect(log.logs()).toContain("404 Not Found");
        expect(state.budget).not.toHaveBeenCalled();
        log.restore();
    });

    it("when Gemini cannot read the photo", async () => {
        seed(true);
        linkTelegramUser();
        const log = quietly();
        state.extract.mockRejectedValueOnce(new Error("All Gemini models failed.\nmodel-a: API key not valid"));
        await POST(photo());
        expect(state.edited.at(-1)).toBe("❌ ما كدرنا نقرا الصورة. جرّب مرة ثانية، أو سوّي الطلب من التطبيق.");
        expect(state.edited.join("\n")).not.toMatch(LEAKS);
        expect(log.logs()).toContain("API key not valid");
        log.restore();
    });

    it("when what was read cannot be saved", async () => {
        seed(true);
        linkTelegramUser();
        const log = quietly();
        state.extract.mockResolvedValueOnce(readOff({ customer_name: "زينب علي", phone: "07700000003" }));
        state.failingWrite = "telegram_pending_orders";
        await POST(photo());
        expect(state.edited.at(-1)).toBe("❌ ما كدرنا نحفظ اللي قريناه من الصورة. دزها مرة ثانية.");
        expect(state.edited.join("\n")).not.toMatch(LEAKS);
        expect(log.logs()).toContain("duplicate key");
        log.restore();
    });

    it("when the order cannot be made, saying so when the store's plan stops it", async () => {
        seed(true);
        linkTelegramUser();
        const log = quietly();
        state.createOrder.mockResolvedValueOnce({ success: false, error: 'insert into "orders" failed: relation "orders" violates constraint' });
        await POST(update("1"));
        expect(state.sent.at(-1)).toBe("❌ ما كدرنا نسوّي الطلب. جرّب مرة ثانية، أو سوّيه من التطبيق.");
        expect(log.logs()).toContain("violates constraint");

        linkTelegramUser();
        state.createOrder.mockResolvedValueOnce({ success: false, error: "Monthly order limit exceeded (100/100)", limitCode: "monthly_limit_exceeded" });
        await POST(update("1"));
        expect(state.sent.at(-1)).toBe("❌ المتجر ما يكدر ياخذ طلبات جديدة هسه. راجع صاحب المتجر.");
        expect(state.sent.join("\n")).not.toMatch(LEAKS);
        expect(state.sent.join("\n")).not.toContain("Monthly order limit");
        log.restore();
    });

    it("when the account cannot be linked", async () => {
        seed(true);
        const log = quietly();
        state.failingWrite = "telegram_employee_link";
        await POST(update("/start abc123"));
        expect(state.sent.at(-1)).toBe("❌ ما كدرنا نربط حسابك. جرّب مرة ثانية بعد دقيقة.");
        expect(state.sent.join("\n")).not.toMatch(LEAKS);
        expect(log.logs()).toContain("duplicate key");
        log.restore();
    });
});
