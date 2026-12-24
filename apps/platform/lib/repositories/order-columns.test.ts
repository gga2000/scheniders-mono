import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { Order, OrderFilters } from "@/types/order";
import { CHIP_PREDICATE_FIELDS } from "@/lib/orders/order-chips";
import { filterOrders } from "@/lib/orders/filter-orders";
import {
    EXPORT_COLUMNS,
    LIST_COLUMNS,
    LIST_COLUMN_NAMES,
    ORDER_MARGIN_COLUMNS,
    ORDER_READ_COLUMNS,
    pickListColumns,
} from "./order-columns";

/**
 * Checked-in copy of `public.orders`' columns on the NEW project
 * (sduvpgqwhxragxtxztur), pulled 2026-10-12 (plus confirmation_dispatched_at,
 * 20261021130000, live 2026-10-22, and the abandoned_cart_* columns,
 * 20261027230000, live 2026-10-27, prime_district, 20261104003155, live
 * 2026-11-04, and courier_name, 20261116192057, live 2026-11-16, and the gift
 * columns gift_message .. payer, 20261129120000, live 2026-12-02, and
 * parcel_count, 20261216075502, live 2026-12-16, and self_confirmed_at and
 * shopper_request and shopper_edited, 20261224185500) with:
 *
 *   select column_name from information_schema.columns
 *   where table_schema = 'public' and table_name = 'orders'
 *   order by ordinal_position;
 *
 * Refresh it when a migration adds or drops an `orders` column. Its only job
 * is to make a typo or a not-yet-migrated column in a select string fail here
 * instead of as a production 400 that blanks the orders page.
 */
const ORDERS_TABLE_COLUMNS = new Set([
    "id", "created_at", "updated_at", "order_id", "customer_name", "phone", "city",
    "governorate_code", "address_details", "items", "price", "status", "whatsapp_link",
    "notes", "rejection_reason", "scheduled_date", "priority", "payment_status",
    "delivery_fee", "discount_amount", "is_return", "original_order_id", "is_archived",
    "secondary_phone", "delivery_slot", "source", "sequence_number", "delivered_at",
    "cancelled_at", "printed_at", "print_count", "last_batch_id", "is_gift", "tag_color",
    "gift_message", "gift_anonymous", "gift_surprise", "recipient_name", "recipient_phone", "payer",
    "is_pinned", "delivery_order_id", "is_reviewed", "is_verified_customer",
    "contact_count", "address_status", "address_issues", "validated_governorate_code",
    "internal_notes", "assigned_to", "assigned_at", "product_cost", "item_unit_costs", "net_profit",
    "is_shop_order", "risk_metadata", "needs_attention", "attention_reasons",
    "original_created_at", "last_contacted_at", "last_status_changed_by_name",
    "last_status_changed_by_avatar", "is_test", "delivery_note", "is_replacement",
    "delivery_company", "waseet_qr_id", "waseet_qr_link", "waseet_status_id",
    "waseet_status_text", "waseet_merchant_price", "waseet_company_price",
    "waseet_submitted_at", "waseet_invoice_id", "completed_at", "version", "tenant_id",
    "refund_status", "refunded_at", "refund_paid_at", "delivered_source", "reason_id", "deleted_at",
    "idempotency_key", "waseet_submit_started_at", "whatsapp_contact_slot",
    "last_followup_by_name", "last_followup_by_avatar", "last_followup_at",
    "last_followup_type", "attribution", "ad_channel", "confirmation_dispatched_at",
    "abandoned_cart_at", "abandoned_cart_outcome", "abandoned_cart_resolved_at",
    "abandoned_cart_resolved_by_name", "abandoned_cart_order_id", "entered_by", "created_via", "take_kind", "taken_by",
    "reviewed_at", "reviewed_by", "prime_district", "guide_practice", "courier_name",
    "parcel_count", "self_confirmed_at", "shopper_request", "shopper_edited",
]);

/** Masked by `v_orders_with_risk` for non-admins; the table does not mask them. */
const MARGIN_COLUMNS = ["product_cost", "item_unit_costs", "net_profit", "waseet_merchant_price", "waseet_company_price"];

function names(select: string): string[] {
    return select.split(",").map(c => c.trim());
}

describe.each([
    ["LIST_COLUMNS", LIST_COLUMNS],
    ["EXPORT_COLUMNS", EXPORT_COLUMNS],
    ["ORDER_READ_COLUMNS", ORDER_READ_COLUMNS],
])("%s", (_label, select) => {
    it("names only real `orders` columns", () => {
        const unknown = names(select).filter(c => !ORDERS_TABLE_COLUMNS.has(c));
        expect(unknown).toEqual([]);
    });

    it("is a plain comma list PostgREST accepts verbatim", () => {
        for (const c of names(select)) expect(c).toMatch(/^[a-z_]+$/);
    });

    it("never selects a margin column the table leaves unmasked", () => {
        expect(names(select).filter(c => MARGIN_COLUMNS.includes(c))).toEqual([]);
    });

    it("has no duplicate columns", () => {
        const cols = names(select);
        expect(new Set(cols).size).toBe(cols.length);
    });
});

describe("ORDER_READ_COLUMNS (the full-row read that replaced select(\"*\"))", () => {
    // Migration 20261021090000 revokes `authenticated`'s SELECT on the margin
    // columns, so `select=*` on `orders` is refused (42501) for every signed-in
    // caller. This is the column set those reads use instead: every column the
    // table has except the margin columns.
    it("is every `orders` column except the margin columns", () => {
        const expected = [...ORDERS_TABLE_COLUMNS].filter(c => !MARGIN_COLUMNS.includes(c)).sort();
        expect(names(ORDER_READ_COLUMNS).sort()).toEqual(expected);
    });

    it("exports the margin set the migration revokes", () => {
        expect([...ORDER_MARGIN_COLUMNS].sort()).toEqual([...MARGIN_COLUMNS].sort());
    });
});

describe("LIST_COLUMNS", () => {
    it("carries what the list needs beyond the old view: channel chips + trust key", () => {
        const cols = names(LIST_COLUMNS);
        for (const c of ["attribution", "ad_channel", "scheduled_date", "tenant_id", "phone"]) {
            expect(cols).toContain(c);
        }
    });

    it("carries is_verified_customer — the duplicate detector and its dismissal both read it", () => {
        // Without it every list row arrives `undefined`, so "Not a duplicate"
        // and "Same customer" are written but never seen, and the banner returns.
        expect(names(LIST_COLUMNS)).toContain("is_verified_customer");
    });

    it("carries every field a status-chip predicate reads", () => {
        // Missing, a predicate reads `undefined` on every row: the Refunded chip
        // and the list it opens were both empty for 53 refunded orders.
        const cols = names(LIST_COLUMNS);
        expect(CHIP_PREDICATE_FIELDS.filter((f) => !cols.includes(f))).toEqual([]);
    });

    it("carries every row field the list filter reads", () => {
        const read = new Set<string>();
        const row = new Proxy({ id: "o1", status: "completed", items: [{ name: "x" }], created_at: "2026-10-12T08:00:00.000Z", notes: "", customer_name: "Customer 1" } as unknown as Order, {
            get(target, key) {
                if (typeof key === "string") read.add(key);
                return Reflect.get(target, key);
            },
        });
        const variants: OrderFilters[] = [
            // `needs_review` is not in the status union but the filter still honours it.
            { status: "needs_review" as OrderFilters["status"] }, { status: "completed" }, { status: "refunds" }, { status: "refunded" },
            { status: "replacements" }, { status: "return_pending" }, { orderType: "refund" }, { orderType: "replacement" },
            { dateFrom: "2026-10-12", dateTo: "2026-10-12" }, { city: "Basra" }, { product: "x" }, { priority: "urgent" },
            { paymentStatus: "cod" }, { adChannel: "instagram" }, { isReturn: true },
        ];
        for (const f of variants) filterOrders([row], f);
        const cols = names(LIST_COLUMNS);
        expect([...read].filter((k) => !cols.includes(k))).toEqual([]);
    });

    it("does not request risk_data — it is attached after the fetch", () => {
        expect(names(LIST_COLUMNS)).not.toContain("risk_data");
    });
});

describe("pickListColumns (realtime payload projection)", () => {
    // A realtime postgres_changes payload carries the whole row: every column
    // the subscriber has SELECT on, which for `authenticated` is all of them.
    const fullRow: Record<string, unknown> = Object.fromEntries(
        [...ORDERS_TABLE_COLUMNS].map((c) => [c, `v:${c}`]),
    );

    it("keeps exactly the LIST_COLUMNS keys", () => {
        expect(Object.keys(pickListColumns(fullRow)).sort()).toEqual([...LIST_COLUMN_NAMES].sort());
    });

    it("drops the margin columns and the idempotency key", () => {
        const picked = pickListColumns(fullRow);
        for (const c of [...MARGIN_COLUMNS, "idempotency_key"]) expect(picked).not.toHaveProperty(c);
    });

    it("does not invent keys a partial payload lacks", () => {
        expect(pickListColumns({ id: "o1", product_cost: 900 })).toEqual({ id: "o1" });
    });
});

/**
 * Every column the app reads from `orders` must be in `authenticated`'s
 * column-level SELECT grant. One missing column refuses the whole read (42501,
 * a 403 in the browser), so the Orders page shows no orders for every shop:
 * on 3 Dec 2026 the six gift columns were added (20261129120000) without a
 * grant and the list was blank until 20261203212945 granted them.
 *
 * 20261021090000 grants every column the table had then except the margin
 * columns. A column added by a later migration is readable only if some
 * migration runs `GRANT SELECT (<col>) ON public.orders TO authenticated`.
 */
describe("authenticated may read every column the app selects", () => {
    const MIGRATIONS_DIR = path.resolve(__dirname, "../../../../packages/supabase/migrations");
    const BASE_GRANT_VERSION = "20261021090000";

    /** SQL statements of each timestamped migration, comments stripped. */
    const migrations = fs.readdirSync(MIGRATIONS_DIR)
        .filter((f) => /^\d{14}_.*\.sql$/.test(f))
        .sort()
        .map((f) => ({
            version: f.slice(0, 14),
            statements: fs.readFileSync(path.join(MIGRATIONS_DIR, f), "utf8")
                .replace(/--[^\n]*/g, "")
                .split(";"),
        }));

    const ORDERS = String.raw`(?:public\.)?"?orders"?`;
    const alterOrders = new RegExp(String.raw`ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?${ORDERS}\s`, "i");
    const addColumn = /ADD\s+COLUMN\s+(?:IF\s+NOT\s+EXISTS\s+)?"?(\w+)"?/gi;
    const grantSelect = new RegExp(String.raw`GRANT\s+SELECT\s*\(([^)]*)\)\s*ON\s+(?:TABLE\s+)?${ORDERS}\s+TO\s+[^;]*\bauthenticated\b`, "gi");

    const addedLater = new Map<string, string>();
    const granted = new Set<string>();
    for (const { version, statements } of migrations) {
        for (const statement of statements) {
            if (version > BASE_GRANT_VERSION && alterOrders.test(statement)) {
                for (const m of statement.matchAll(addColumn)) {
                    if (!addedLater.has(m[1])) addedLater.set(m[1], version);
                }
            }
            for (const m of statement.matchAll(grantSelect)) {
                for (const c of m[1].split(",")) granted.add(c.trim().replace(/"/g, ""));
            }
        }
    }

    it("finds the later column adds and grants (the parser still matches the migrations)", () => {
        expect(addedLater.get("gift_message")).toBe("20261129120000");
        expect(granted.has("courier_name")).toBe(true);
    });

    it.each([
        ["LIST_COLUMNS", LIST_COLUMNS],
        ["EXPORT_COLUMNS", EXPORT_COLUMNS],
        ["ORDER_READ_COLUMNS", ORDER_READ_COLUMNS],
    ])("%s names no column added after the base grant without its own grant", (_label, select) => {
        const ungranted = names(select)
            .filter((c) => addedLater.has(c) && !granted.has(c))
            .map((c) => `${c} (added ${addedLater.get(c)})`);
        expect(ungranted).toEqual([]);
    });
});
