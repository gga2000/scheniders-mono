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
    sent: [] as string[],
    edited: [] as string[],
    createOrder: vi.fn(),
    extract: vi.fn(async () => ({})),
    spend: vi.fn(),
}));

class FakeQuery implements PromiseLike<{ data: Row[] | null; error: null }> {
    private filters: [string, unknown][] = [];
    private within: [string, unknown[]][] = [];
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
    update() {
        return this;
    }
    insert(row: Row) {
        state.upserts.push({ table: this.table, row });
        return this;
    }
    upsert(row: Row) {
        state.upserts.push({ table: this.table, row });
        return this;
    }
    private rows(): Row[] {
        return (state.tables[this.table] ?? []).filter(
            (r) =>
                this.filters.every(([c, v]) => r[c] === v) &&
                this.within.every(([c, values]) => values.includes(r[c])),
        );
    }
    async maybeSingle() {
        return { data: this.rows()[0] ?? null, error: null };
    }
    then<T1 = { data: Row[] | null; error: null }, T2 = never>(
        onfulfilled?: ((value: { data: Row[] | null; error: null }) => T1 | PromiseLike<T1>) | null,
        onrejected?: ((reason: unknown) => T2 | PromiseLike<T2>) | null,
    ): PromiseLike<T1 | T2> {
        return Promise.resolve({ data: this.rows(), error: null as null }).then(onfulfilled, onrejected);
    }
}

vi.mock("@/lib/supabase-server", () => ({
    createSupabaseServiceClient: () => ({ from: (table: string) => new FakeQuery(table) }),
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
    downloadFile: async () => ({ buffer: Buffer.from(""), mimeType: "image/png" }),
}));

vi.mock("@/lib/gemini-order-extractor", () => ({
    extractOrderFromImage: state.extract,
}));

vi.mock("@/lib/gemini-budget", () => ({ spendGeminiCall: state.spend }));

vi.mock("@/lib/order-service", () => ({
    createOrderForTenant: state.createOrder,
}));

// member_has_permission: the role default unless a test switches it off.
const memberHasPermission = vi.hoisted(() => vi.fn(async (member: { role: string }) => member.role !== "viewer"));
vi.mock("@/lib/auth/member-has-permission", () => ({ memberHasPermission }));

import { POST } from "./route";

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

function photo() {
    return new NextRequest("http://x/api/telegram/webhook", {
        method: "POST",
        headers: { "x-telegram-bot-api-secret-token": SECRET },
        body: JSON.stringify({
            update_id: 2,
            message: { message_id: 11, from: { id: TG_USER }, chat: { id: 1 }, photo: [{ file_id: "f1", file_unique_id: "u1", width: 800, height: 600 }] },
        }),
    });
}

beforeEach(() => {
    vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", SECRET);
    state.upserts = [];
    state.sent = [];
    state.edited = [];
    state.extract.mockClear();
    state.spend.mockReset();
    state.spend.mockResolvedValue({ ok: true, ticket: { use: () => undefined } });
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
    it("counts the photo read against the employee's store and pays Gemini with that ticket", async () => {
        seed(true);
        linkTelegramUser();
        await POST(photo());
        expect(state.spend).toHaveBeenCalledWith(TENANT);
        const ticket = (await state.spend.mock.results[0].value).ticket;
        expect(state.extract.mock.calls[0]).toEqual([ticket, expect.any(Buffer), "image/png"]);
    });

    it("tells the employee and does not read the photo when the budget refuses", async () => {
        seed(true);
        linkTelegramUser();
        state.spend.mockResolvedValueOnce({ ok: false, code: "gemini_store_day", retryAfterSeconds: 3600 });
        await POST(photo());
        expect(state.extract).not.toHaveBeenCalled();
        expect(state.edited.at(-1)).toContain("متجرك خلّص قراءات الذكاء الاصطناعي لليوم");

        state.spend.mockResolvedValueOnce({ ok: false, code: "gemini_budget_unreadable", retryAfterSeconds: 60 });
        await POST(photo());
        expect(state.extract).not.toHaveBeenCalled();
        expect(state.edited.at(-1)).toBe("ما كدرنا نقرا الصورة هسه. جرّب مرة ثانية بعد دقيقة.");
    });
});
