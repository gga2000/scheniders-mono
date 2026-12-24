import { z } from "zod";
import type { Order } from "@/types/order";
import { ORDER_STATUSES, type OrderStatusKey } from "@/lib/order-status-labels";
import { canSeeMoney, McpToolError } from "@/lib/mcp/tool";
import { SEARCH_LIMIT } from "@/lib/mcp/orders";
import { baghdadDayEnd, baghdadDayStart, baghdadTime, baghdadToday, iqd, shopperText } from "@/lib/mcp/format";
import type { McpCaller } from "@/lib/mcp/caller";
import { inTransitSince, STUCK_ORDERS_HREF, STUCK_TRANSIT_DAYS, stuckOrderIds, type InTransitRow, type TransitHistoryRow } from "@/lib/orders/stuck-in-transit";
import { matchQuickAnswers, QUICK_ANSWERS } from "@/lib/support/quick-answers";
import { hidePhones } from "@/lib/helper/phones";
import { daysBetween, periodBefore, periodInstants, type Period } from "@/lib/helper/period";
import { defineHelperTool } from "@/lib/helper/tool";

const daySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const PAGE = 1000;
const MAX_DAYS = 93;
const TOP = 5;
const DEFAULT_LOW_STOCK = 5;
/** Rows on a card, and named to the model. */
const LIST_MAX = 8;

/** What a shopper typed: one quoted line, with no phone number in it. */
const typed = (value: string | null | undefined, max = 80) => hidePhones(shopperText(value, max));

type Page = { data: unknown[] | null; error: { message: string } | null };
async function readAll<T>(page: (from: number, to: number) => PromiseLike<Page>): Promise<T[]> {
    const rows: T[] = [];
    for (let offset = 0; ; offset += PAGE) {
        const { data, error } = await page(offset, offset + PAGE - 1);
        if (error) throw error;
        rows.push(...((data ?? []) as T[]));
        if (!data || data.length < PAGE) return rows;
    }
}

// ── Numbers ─────────────────────────────────────────────────────────────────

type NumbersRow = Pick<Order, "status" | "city" | "items" | "rejection_reason"> & { price?: number | null };

const isDelivered = (r: NumbersRow) => r.status === "delivered" || r.status === "completed";
const isRejected = (r: NumbersRow) => r.status === "rejected";

function side(rows: readonly NumbersRow[], money: boolean) {
    const delivered = rows.filter(isDelivered);
    const rejected = rows.filter(isRejected).length;
    const ended = delivered.length + rejected;
    return {
        orders: rows.length,
        delivered: delivered.length,
        rejected,
        rate: ended === 0 ? null : Math.round((delivered.length / ended) * 100),
        ...(money ? { revenue: delivered.reduce((sum, r) => sum + (r.price ?? 0), 0) } : {}),
    };
}

/** The biggest groups, as "name count" pairs. */
function top(names: readonly string[]): string {
    const counts = new Map<string, number>();
    for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1]).slice(0, TOP).map(([name, n]) => `${name} ${n}`).join("; ") || "none";
}

export const shopNumbers = defineHelperTool({
    name: "shop_numbers",
    description:
        "The shop's orders between two Baghdad days (inclusive), by the day the order was made, next to the period before it: " +
        "how many orders, delivered, rejected, the delivery rate, revenue when this person may see money, best products, cities and reject reasons. " +
        "Use it for sales, order counts, best sellers, comparisons and why rejects rose. It picks and names the period to compare with. " +
        "Abandoned carts, returns and test orders are left out. Orders still on the way are not in the delivery rate.",
    input: z.object({ from: daySchema, to: daySchema }),
    async run({ caller, card }, period) {
        const today = baghdadToday();
        const to = period.to > today ? today : period.to;
        const now: Period = { from: period.from, to };
        const days = daysBetween(now.from, now.to);
        if (days < 1) throw new McpToolError("`to` must be on or after `from`, and not in the future.");
        if (days > MAX_DAYS) throw new McpToolError(`Use at most ${MAX_DAYS} days.`);
        const before = periodBefore(now);
        const money = canSeeMoney(caller);

        // Without the right to see money, the price is not even read.
        const columns = `status, city, items, rejection_reason${money ? ", price" : ""}`;
        const read = (p: Period) => {
            const { start, end } = periodInstants(p, today, now);
            return readAll<NumbersRow>((a, b) =>
                caller.db
                    .from("orders")
                    .select(columns)
                    .eq("tenant_id", caller.tenantId)
                    .is("deleted_at", null)
                    .eq("is_test", false)
                    .eq("is_return", false)
                    .neq("status", "pending_checkout")
                    .gte("created_at", start)
                    .lt("created_at", end)
                    .order("id")
                    .range(a, b),
            );
        };
        const [rows, rowsBefore] = await Promise.all([read(now), read(before)]);
        const a = side(rows, money);
        const b = side(rowsBefore, money);
        const untilNow = now.to === today;
        card({ kind: "numbers", period: now, before, untilNow, now: a, then: b });

        const line = (p: Period, s: ReturnType<typeof side>, all: readonly NumbersRow[]) =>
            [
                `${p.from} to ${p.to}: ${s.orders} orders, ${s.delivered} delivered, ${s.rejected} rejected, delivery rate ${s.rate === null ? "none ended yet" : `${s.rate}%`}` +
                    (s.revenue !== undefined ? `, revenue of the delivered ${iqd(s.revenue)}` : ""),
                `  by status: ${ORDER_STATUSES.map((k) => [k, all.filter((r) => r.status === k).length] as const).filter(([, n]) => n > 0).map(([k, n]) => `${k} ${n}`).join(", ") || "none"}`,
                `  best products (orders): ${top(all.flatMap((r) => (r.items ?? []).map((i) => i.name)))}`,
                `  biggest cities: ${top(all.map((r) => typed(r.city, 40)))}`,
                `  rejected by city: ${top(all.filter(isRejected).map((r) => typed(r.city, 40)))}`,
                `  reject reasons: ${top(all.filter(isRejected).map((r) => (r.rejection_reason ? typed(r.rejection_reason) : "no reason written")))}`,
            ].join("\n");
        return [
            line(now, a, rows),
            `Compared with${untilNow ? " (up to the same hour)" : ""}:`,
            line(before, b, rowsBefore),
            ...(money ? [] : ["This person's account may not see revenue."]),
        ].join("\n");
    },
});

// ── Orders ──────────────────────────────────────────────────────────────────

type OrderRow = Pick<Order, "id" | "order_id" | "created_at" | "customer_name" | "city" | "status" | "items" | "is_return" | "rejection_reason">;
const ORDER_COLUMNS = "id, order_id, created_at, customer_name, city, status, items, is_return, rejection_reason";

export const findOrders = defineHelperTool({
    name: "find_orders",
    description:
        "Find orders, newest first, by order number, customer name or phone (`query`; pass a [phone-1] mark exactly as written), by status, or by the days they were made. " +
        "Phone numbers and street addresses are not shown to you; the card under your answer opens each order.",
    input: z.object({
        query: z.string().trim().min(1).max(100).optional(),
        status: z.enum(ORDER_STATUSES).optional(),
        from: daySchema.optional(),
        to: daySchema.optional(),
    }),
    async run({ caller, card, phones }, input) {
        let rows: OrderRow[];
        let total: number;
        if (input.query) {
            const { data, error } = await caller.db
                .rpc("search_orders_v2", { p_tenant_id: caller.tenantId, p_term: phones.resolve(input.query), p_limit: SEARCH_LIMIT })
                .select(`${ORDER_COLUMNS}, deleted_at`);
            if (error) throw error;
            rows = ((data ?? []) as unknown as (OrderRow & { deleted_at: string | null })[]).filter(
                (o) =>
                    o.deleted_at === null &&
                    (!input.status || o.status === input.status) &&
                    (!input.from || o.created_at >= baghdadDayStart(input.from)) &&
                    (!input.to || Date.parse(o.created_at) < Date.parse(baghdadDayEnd(input.to))),
            );
            total = rows.length;
        } else {
            let q = caller.db
                .from("orders")
                .select(ORDER_COLUMNS, { count: "exact" })
                .eq("tenant_id", caller.tenantId)
                .is("deleted_at", null)
                .eq("is_test", false);
            if (input.status) q = q.eq("status", input.status);
            if (input.from) q = q.gte("created_at", baghdadDayStart(input.from));
            if (input.to) q = q.lt("created_at", baghdadDayEnd(input.to));
            const { data, error, count } = await q.order("created_at", { ascending: false }).limit(LIST_MAX);
            if (error) throw error;
            rows = (data ?? []) as unknown as OrderRow[];
            total = count ?? rows.length;
        }
        if (rows.length === 0) return "No orders match.";
        const shown = rows.slice(0, LIST_MAX);
        card({
            kind: "orders",
            total,
            rows: shown.map((o) => ({ id: o.id, number: o.order_id, customer: o.customer_name ?? "", status: o.status as OrderStatusKey })),
        });
        return [
            `${total} order(s); the ${shown.length} shown:`,
            ...shown.map(
                (o) =>
                    `#${o.order_id}${o.is_return ? " [return]" : ""} | ${baghdadTime(o.created_at)} | ${o.status} | ${typed(o.customer_name)} | ${typed(o.city, 40)} | ` +
                    (o.items ?? []).map((i) => `${i.quantity}× ${i.name}`).join("; ") +
                    (o.rejection_reason ? ` | reject reason ${typed(o.rejection_reason)}` : ""),
            ),
        ].join("\n");
    },
});

// ── Stock ───────────────────────────────────────────────────────────────────

type StockRow = {
    id: string;
    name: string;
    price: number | null;
    stock_quantity: number | null;
    reserved_quantity: number | null;
    low_stock_threshold: number | null;
};
type ProductRow = StockRow & {
    is_visible: boolean | null;
    website_price: number | null;
    sell_unit: string | null;
    unit_step: number | null;
    product_variants: (StockRow & { is_enabled: boolean | null })[];
};

type StockLine = { name: string; available: number; low: boolean; href: string; text: string };

/** Every line that is counted on its own: each size of a product with sizes, else the product. */
async function readStock(caller: McpCaller, search?: string): Promise<StockLine[]> {
    const term = search?.replace(/[%,()"\\]/g, " ").trim();
    const products = await readAll<ProductRow>((a, b) => {
        const q = caller.db
            .from("products")
            .select(
                "id, name, price, website_price, stock_quantity, reserved_quantity, low_stock_threshold, is_visible, sell_unit, unit_step, " +
                    "product_variants(id, name, price, stock_quantity, reserved_quantity, low_stock_threshold, is_enabled)",
            )
            .eq("tenant_id", caller.tenantId)
            .eq("is_archived", false)
            .or("is_supply.is.null,is_supply.eq.false");
        return (term ? q.or(`name.ilike.%${term}%,sku.ilike.%${term}%`) : q).order("name").order("id").range(a, b);
    });
    return products.flatMap((p) => {
        const lineOf = (r: StockRow, name: string): StockLine => {
            const inStock = r.stock_quantity ?? 0;
            const reserved = r.reserved_quantity ?? 0;
            const available = inStock - reserved;
            const low = available <= (r.low_stock_threshold ?? DEFAULT_LOW_STOCK);
            return {
                name,
                available,
                low,
                href: `/products/${p.id}`,
                text:
                    `${name}: ${available} available (${inStock} on the shelf, ${reserved} held by confirmed orders)${low ? ", low" : ""}, price ${iqd(r.price ?? p.price)}` +
                    (p.website_price !== null && r.price === null ? `, website charges ${iqd(p.website_price)}` : "") +
                    (p.sell_unit ? `, counted in steps of ${p.unit_step} ${p.sell_unit}` : "") +
                    (p.is_visible === false ? ", hidden from the store" : ""),
            };
        };
        const sizes = p.product_variants.filter((v) => v.is_enabled !== false);
        return sizes.length > 0 ? sizes.map((v) => lineOf(v, `${p.name} - ${v.name}`)) : [lineOf(p, p.name)];
    });
}

export const stock = defineHelperTool({
    name: "stock",
    description:
        "Products with how many are left to sell and their price. `search` is part of the name or SKU; `low_only` lists what is about to run out. " +
        "When a person names a product, look it up here first to get its exact name.",
    input: z.object({ search: z.string().trim().min(1).max(80).optional(), low_only: z.boolean().default(false) }),
    async run({ caller, card }, input) {
        const lines = (await readStock(caller, input.search)).filter((l) => !input.low_only || l.low);
        if (lines.length === 0) return input.low_only ? "Nothing is low." : "No product matches. Try a shorter part of the name.";
        const sorted = [...lines].sort((a, b) => a.available - b.available);
        const shown = sorted.slice(0, LIST_MAX);
        card({ kind: "stock", total: lines.length, rows: shown.map(({ name, available, low, href }) => ({ name, available, low, href })) });
        return [`${lines.length} line(s), fewest first; the ${shown.length} shown:`, ...shown.map((l) => l.text)].join("\n");
    },
});

// ── Waiting now ─────────────────────────────────────────────────────────────

const DEAD_CHILD_STATUSES = ["cancelled", "rejected", "refund_failed"];

export const waitingNow = defineHelperTool({
    name: "waiting_now",
    description:
        `What needs the team's hands right now: new orders to confirm, confirmed orders not sent yet, parcels out ${STUCK_TRANSIT_DAYS} days or more, pieces that must come back, and products running low. ` +
        "Use it for «شنو عليه هسه» and any question about what to do next.",
    input: z.object({}),
    async run({ caller, card }) {
        const live = () =>
            caller.db
                .from("orders")
                .select("id", { count: "exact", head: true })
                .eq("tenant_id", caller.tenantId)
                .is("deleted_at", null)
                .eq("is_archived", false)
                .eq("is_test", false);
        const [toConfirm, toSend, out, back, lines] = await Promise.all([
            live().eq("status", "new"),
            live().eq("status", "confirmed"),
            caller.db
                .from("orders")
                .select("id, updated_at")
                .eq("tenant_id", caller.tenantId)
                .eq("status", "in_transit")
                .is("deleted_at", null)
                .eq("is_archived", false),
            caller.db
                .from("after_sale_items")
                .select("id, child:orders!after_sale_items_order_id_fkey!inner(status, deleted_at)", { count: "exact", head: true })
                .eq("tenant_id", caller.tenantId)
                .eq("direction", "back")
                .eq("expects_back", true)
                .is("disposition", null)
                .is("child.deleted_at", null)
                .not("child.status", "in", `(${DEAD_CHILD_STATUSES.join(",")})`),
            readStock(caller),
        ]);
        for (const { error } of [toConfirm, toSend, out, back]) if (error) throw error;

        const parcels = (out.data ?? []) as InTransitRow[];
        let late = 0;
        if (parcels.length > 0) {
            const { data, error } = await caller.db
                .from("order_status_history")
                .select("order_id, changed_at")
                .eq("tenant_id", caller.tenantId)
                .eq("to_status", "in_transit")
                .in("order_id", parcels.map((o) => o.id));
            if (error) throw error;
            late = stuckOrderIds(inTransitSince(parcels, (data ?? []) as TransitHistoryRow[])).length;
        }

        const rows = [
            { what: "confirm" as const, count: toConfirm.count ?? 0, href: "/orders?status=new&dates=all" },
            { what: "send" as const, count: toSend.count ?? 0, href: "/orders?status=confirmed&dates=all" },
            { what: "late" as const, count: late, href: STUCK_ORDERS_HREF },
            { what: "returns" as const, count: back.count ?? 0, href: "/returns" },
            { what: "stock" as const, count: lines.filter((l) => l.low).length, href: "/products" },
        ];
        card({ kind: "waiting", rows });
        const count = Object.fromEntries(rows.map((r) => [r.what, r.count]));
        return [
            `New orders to confirm: ${count.confirm}`,
            `Confirmed, not sent yet: ${count.send}`,
            `Out with the courier ${STUCK_TRANSIT_DAYS} days or more: ${count.late}`,
            `Pieces that must come back from refunds and exchanges: ${count.returns}`,
            `Products running low: ${count.stock}`,
        ].join("\n");
    },
});

// ── How to ──────────────────────────────────────────────────────────────────

export const howTo = defineHelperTool({
    name: "how_to",
    description:
        "How to do something in the app, with the page that does it. Give the topic in a few words of the person's own language. " +
        "Explain only what the result says; if nothing fits, say so and point to the Help button.",
    input: z.object({ topic: z.string().trim().min(2).max(200) }),
    async run({ card, playApp }, { topic }) {
        const answers = playApp ? QUICK_ANSWERS.filter((qa) => !qa.pays) : QUICK_ANSWERS;
        const found = matchQuickAnswers(topic, 3, answers);
        if (found.length === 0) return `Nothing fits. The answers there are: ${answers.map((qa) => qa.question.ar).join(" | ")}`;
        card({ kind: "page", title: found[0].question, href: found[0].href });
        return found.map((qa) => `${qa.question.ar}\n${qa.answer.ar}\n(English: ${qa.answer.en})`).join("\n\n");
    },
});
