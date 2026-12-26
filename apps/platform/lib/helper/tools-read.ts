import { amountOf, formatAmount, matchesAllTokens, perStepLabel, productSoldBy, searchTokens, type SoldBy } from "@scheniders/shared";
import { z } from "zod";
import type { Order } from "@/types/order";
import { ORDER_STATUSES, type OrderStatusKey } from "@/lib/order-status-labels";
import { memberHasPermission } from "@/lib/auth/member-has-permission";
import { canSeeMoney, McpToolError } from "@/lib/mcp/tool";
import { SEARCH_LIMIT } from "@/lib/mcp/orders";
import { baghdadDayEnd, baghdadDayStart, baghdadTime, baghdadToday, iqd, shopperText } from "@/lib/mcp/format";
import type { McpCaller } from "@/lib/mcp/caller";
import { firstNonNullWithin } from "@/lib/order-window";
import { STUCK_ORDERS_HREF, STUCK_TRANSIT_DAYS, stuckOrderIds } from "@/lib/orders/stuck-in-transit";
import { readInTransitSince } from "@/lib/orders/stuck-in-transit-read";
import { hidePhones } from "@/lib/helper/phones";
import { canOpenPage } from "@/lib/helper/pages";
import { daysBetween, periodBefore, periodInstants, type Period } from "@/lib/helper/period";
import { defineHelperTool } from "@/lib/helper/tool";
import { HELPER_TOPICS } from "@/lib/helper/topics";

const daySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const PAGE = 1000;
const MAX_DAYS = 93;
const TOP = 5;
const DEFAULT_LOW_STOCK = 5;
/** Rows on a card, and named to the model. */
const LIST_MAX = 8;
/** Product names offered when a search finds none: merchants say «انفوي» for a product filed as Envoy. */
const NAMES_MAX = 60;

/** What a shopper typed: one quoted line with no phone number in it, hidden before the cut so no half of one is left. */
const typed = (value: string | null | undefined, max = 80) => shopperText(hidePhones(value ?? ""), max);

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

type NumbersRow = Pick<Order, "status" | "city" | "items" | "rejection_reason">;

const isDelivered = (r: NumbersRow) => r.status === "delivered" || r.status === "completed";
const isRejected = (r: NumbersRow) => r.status === "rejected";

function side(rows: readonly NumbersRow[], sold: Sold | null) {
    const delivered = rows.filter(isDelivered);
    const rejected = rows.filter(isRejected).length;
    const ended = delivered.length + rejected;
    return {
        orders: rows.length,
        delivered: delivered.length,
        rejected,
        rate: ended === 0 ? null : Math.round((delivered.length / ended) * 100),
        ...(sold ? { revenue: sold.revenue } : {}),
    };
}

type Sold = { orders: number; revenue: number };

/**
 * What the shop sold in a period, by the Finances page's rule
 * (finance_summary_core): a delivered or completed order, on the day it was
 * delivered, whatever day it was made; archived ones too.
 */
async function readSold(caller: McpCaller, start: string, end: string): Promise<Sold> {
    const rows = await readAll<{ price: number | null }>((a, b) =>
        caller.db
            .from("orders")
            .select("price")
            .eq("tenant_id", caller.tenantId)
            .is("deleted_at", null)
            .is("take_kind", null)
            .eq("is_test", false)
            .eq("is_return", false)
            .in("status", ["delivered", "completed"])
            .or(firstNonNullWithin(["delivered_at", "completed_at"], start, end))
            .order("id")
            .range(a, b),
    );
    return { orders: rows.length, revenue: rows.reduce((sum, r) => sum + Number(r.price ?? 0), 0) };
}

/** The biggest groups, as "name count" pairs. */
function top(names: readonly string[]): string {
    const counts = new Map<string, number>();
    for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1]).slice(0, TOP).map(([name, n]) => `${name} ${n}`).join("; ") || "none";
}

export const shopNumbers = defineHelperTool({
    name: "shop_numbers",
    doing: "count",
    description:
        "The shop's orders between two Baghdad days (inclusive), by the day the order was made, next to the period before it: " +
        "how many orders, delivered, rejected, the delivery rate, best products, cities and reject reasons, plus the sales money when this person may see it. " +
        "Sales money counts on the day an order was delivered, as on the Finances page, so its orders are not the same as the ones made in the period. " +
        "Use it for sales, order counts, best sellers, comparisons and why rejects rose. It picks and names the period to compare with. " +
        "Abandoned carts, returns, archived and test orders are left out. Orders still on the way are not in the delivery rate.",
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

        const read = async (p: Period) => {
            const { start, end } = periodInstants(p, today, now);
            const made = readAll<NumbersRow>((a, b) =>
                caller.db
                    .from("orders")
                    .select("status, city, items, rejection_reason")
                    .eq("tenant_id", caller.tenantId)
                    .is("deleted_at", null)
                    .is("take_kind", null)
                    .eq("is_archived", false)
                    .eq("is_test", false)
                    .eq("is_return", false)
                    .neq("status", "pending_checkout")
                    .gte("created_at", start)
                    .lt("created_at", end)
                    .order("id")
                    .range(a, b),
            );
            // Without the right to see money, the price is not even read.
            const [rows, sold] = await Promise.all([made, money ? readSold(caller, start, end) : null]);
            return { rows, sold };
        };
        const [{ rows, sold }, { rows: rowsBefore, sold: soldBefore }] = await Promise.all([read(now), read(before)]);
        const a = side(rows, sold);
        const b = side(rowsBefore, soldBefore);
        const untilNow = now.to === today;
        card({ kind: "numbers", period: now, before, untilNow, now: a, then: b });

        const line = (p: Period, s: ReturnType<typeof side>, all: readonly NumbersRow[], money: Sold | null) =>
            [
                `${p.from} to ${p.to}: ${s.orders} orders made; of these ${s.delivered} delivered, ${s.rejected} rejected, delivery rate ${s.rate === null ? "none ended yet" : `${s.rate}%`}`,
                ...(money ? [`  sales money: ${iqd(money.revenue)} from ${money.orders} orders that were delivered in these days`] : []),
                `  by status: ${ORDER_STATUSES.map((k) => [k, all.filter((r) => r.status === k).length] as const).filter(([, n]) => n > 0).map(([k, n]) => `${k} ${n}`).join(", ") || "none"}`,
                `  best products (orders): ${top(all.flatMap((r) => (r.items ?? []).map((i) => i.name)))}`,
                `  biggest cities: ${top(all.map((r) => typed(r.city, 40)))}`,
                `  rejected by city: ${top(all.filter(isRejected).map((r) => typed(r.city, 40)))}`,
                `  reject reasons: ${top(all.filter(isRejected).map((r) => (r.rejection_reason ? typed(r.rejection_reason) : "no reason written")))}`,
            ].join("\n");
        return [
            line(now, a, rows, sold),
            `Compared with${untilNow ? " (up to the same hour)" : ""}:`,
            line(before, b, rowsBefore, soldBefore),
            ...(money ? [] : ["This person's account may not see sales money."]),
        ].join("\n");
    },
});

// ── Orders ──────────────────────────────────────────────────────────────────

type OrderRow = Pick<Order, "id" | "order_id" | "created_at" | "customer_name" | "city" | "status" | "items" | "is_return" | "is_archived" | "rejection_reason">;
type FoundRow = OrderRow & Pick<Order, "deleted_at" | "is_test" | "take_kind">;
const ORDER_COLUMNS = "id, order_id, created_at, customer_name, city, status, items, is_return, is_archived, rejection_reason";
const PHONE_MARK = /\[phone-\d+\]/;

/** A city as a database pattern: letters people swap (أ/ا, ة/ه, ى/ي) match any one letter, and nothing typed is a wildcard. */
const cityPattern = (city: string) => `%${city.replace(/[%_\\*]/g, " ").trim().replace(/[آأإٱاةهىيئ]/g, "_")}%`;

export const findOrders = defineHelperTool({
    name: "find_orders",
    doing: "search",
    description:
        "Find orders, newest first, by order number, customer name or phone (`query`; pass a [phone-1] mark exactly as written), by city, by status, or by the days they were made. " +
        "For how many orders came or were rejected in a period, use `shop_numbers`. " +
        "Phone numbers and street addresses are not shown to you; the card under your answer opens each order.",
    input: z.object({
        query: z.string().trim().min(1).max(100).optional(),
        city: z.string().trim().min(2).max(60).optional().describe("As it is written on orders, in Arabic"),
        status: z.enum(ORDER_STATUSES).optional(),
        from: daySchema.optional(),
        to: daySchema.optional(),
    }),
    async run({ caller, card, nothing, phones }, input) {
        let rows: OrderRow[];
        let total: number;
        let atLeast = false;
        const city = searchTokens(input.city ?? "");
        if (input.query) {
            // A phone is looked for alone: the words around it are the person's, not the order's.
            const term = phones.resolve(PHONE_MARK.exec(input.query)?.[0] ?? input.query);
            const { data, error } = await caller.db
                .rpc("search_orders_v2", { p_tenant_id: caller.tenantId, p_term: term, p_limit: SEARCH_LIMIT })
                .select(`${ORDER_COLUMNS}, deleted_at, is_test, take_kind`);
            if (error) throw error;
            const found = (data ?? []) as unknown as FoundRow[];
            // Archived ones stay: someone asking for one order by its number wants that order.
            rows = found.filter(
                (o) =>
                    o.deleted_at === null &&
                    !o.is_test &&
                    !o.take_kind &&
                    matchesAllTokens(o.city ?? "", city) &&
                    (!input.status || o.status === input.status) &&
                    (!input.from || o.created_at >= baghdadDayStart(input.from)) &&
                    (!input.to || Date.parse(o.created_at) < Date.parse(baghdadDayEnd(input.to))),
            );
            total = rows.length;
            atLeast = found.length >= SEARCH_LIMIT;
        } else {
            let q = caller.db
                .from("orders")
                .select(ORDER_COLUMNS, { count: "exact" })
                .eq("tenant_id", caller.tenantId)
                .is("deleted_at", null)
                .is("take_kind", null)
                .eq("is_archived", false)
                .eq("is_test", false);
            if (input.city) q = q.ilike("city", cityPattern(input.city));
            if (input.status) q = q.eq("status", input.status);
            if (input.from) q = q.gte("created_at", baghdadDayStart(input.from));
            if (input.to) q = q.lt("created_at", baghdadDayEnd(input.to));
            const { data, error, count } = await q.order("created_at", { ascending: false }).limit(LIST_MAX);
            if (error) throw error;
            rows = (data ?? []) as unknown as OrderRow[];
            total = count ?? rows.length;
        }
        if (rows.length === 0) {
            nothing();
            return "No orders match.";
        }
        const shown = rows.slice(0, LIST_MAX);
        card({
            kind: "orders",
            total,
            atLeast,
            rows: shown.map((o) => ({ id: o.id, number: o.order_id, customer: o.customer_name ?? "", status: o.status as OrderStatusKey })),
        });
        return [
            `${atLeast ? "At least " : ""}${total} order(s); the ${shown.length} shown:`,
            ...shown.map(
                (o) =>
                    `#${o.order_id}${o.is_return ? " [return]" : ""}${o.is_archived ? " [archived]" : ""} | ${baghdadTime(o.created_at)} | ${o.status} | ${typed(o.customer_name)} | ${typed(o.city, 40)} | ` +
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
    sku: string | null;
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

type StockLine = { name: string; available: number; soldBy: SoldBy | null; low: boolean; href: string; /** What a search looks in. */ search: string; text: string };
type Stock = {
    /** Every line that is counted on its own: each size of a product with sizes, else the product. */
    lines: StockLine[];
    /** Products at or under their low line, counted as the Products page counts them. */
    lowProducts: number;
};

const left = (r: StockRow) => (r.stock_quantity ?? 0) - (r.reserved_quantity ?? 0);
const isLow = (r: StockRow) => left(r) <= (r.low_stock_threshold ?? DEFAULT_LOW_STOCK);

async function readStock(caller: McpCaller): Promise<Stock> {
    const products = await readAll<ProductRow>((a, b) =>
        caller.db
            .from("products")
            .select(
                "id, name, sku, price, website_price, stock_quantity, reserved_quantity, low_stock_threshold, is_visible, sell_unit, unit_step, " +
                    "product_variants(id, name, sku, price, stock_quantity, reserved_quantity, low_stock_threshold, is_enabled)",
            )
            .eq("tenant_id", caller.tenantId)
            .eq("is_archived", false)
            // Supplies and filler are no stock to sell; the Products page hides them too.
            .or("is_supply.is.null,is_supply.eq.false")
            .or("is_filler.is.null,is_filler.eq.false")
            .order("name")
            .order("id")
            .range(a, b),
    );
    const lines = products.flatMap((p) => {
        const soldBy = productSoldBy(p);
        const amount = (n: number) => (soldBy ? formatAmount(amountOf(n, soldBy.step), soldBy.unit, "en") : String(n));
        const lineOf = (r: StockRow, name: string, sku: string | null): StockLine => {
            const low = isLow(r);
            const price = r.price ?? p.price;
            // A size's own price, else the product's website price, else its price (apps/storefront/lib/catalogue-line.ts).
            const website = (r === p ? null : r.price) ?? p.website_price ?? p.price;
            return {
                name,
                available: left(r),
                soldBy,
                low,
                href: `/products/${p.id}/edit`,
                search: `${name} ${p.sku ?? ""} ${sku ?? ""}`,
                text:
                    `${name}: ${amount(left(r))} available (${amount(r.stock_quantity ?? 0)} on the shelf, ${amount(r.reserved_quantity ?? 0)} held by confirmed orders)${low ? ", low" : ""}, ` +
                    `price ${iqd(price)}${soldBy ? ` ${perStepLabel(p, "en")}` : ""}` +
                    (website === price ? "" : `, website charges ${iqd(website)}`) +
                    (p.is_visible === false ? ", hidden from the store" : ""),
            };
        };
        const sizes = p.product_variants.filter((v) => v.is_enabled !== false);
        return sizes.length > 0 ? sizes.map((v) => lineOf(v, `${p.name} - ${v.name}`, v.sku)) : [lineOf(p, p.name, null)];
    });
    return { lines, lowProducts: products.filter(isLow).length };
}

export const stock = defineHelperTool({
    name: "stock",
    doing: "stock",
    description:
        "Products with how many are left to sell and their price. `search` is part of the name or SKU; `low_only` lists what is about to run out. " +
        "When a person names a product, look it up here first to get its exact name. When nothing matches, the shop's product names come back: " +
        "pick the one they meant (people write «انفوي» for Envoy), or ask.",
    input: z.object({ search: z.string().trim().min(1).max(80).optional(), low_only: z.boolean().default(false) }),
    async run({ caller, card, nothing }, input) {
        const { lines } = await readStock(caller);
        if (lines.length === 0) return "This shop has no products yet.";
        // «اللوز» and «العطر الأحمر» are filed as «لوز» and «عطر أحمر».
        const words = searchTokens(input.search ?? "").map((word) => word.replace(/^ال(?=.{2})/, ""));
        const named = lines.filter((l) => matchesAllTokens(l.search, words));
        if (named.length === 0) {
            nothing();
            const names = [...new Set(lines.map((l) => l.name))];
            return `No product matches "${input.search}". The shop's products${names.length > NAMES_MAX ? ` (${NAMES_MAX} of ${names.length})` : ""}: ${names.slice(0, NAMES_MAX).join(" | ")}`;
        }
        const wanted = named.filter((l) => !input.low_only || l.low);
        if (wanted.length === 0) return "Nothing is low.";
        const sorted = [...wanted].sort((a, b) => a.available - b.available);
        const shown = sorted.slice(0, LIST_MAX);
        card({ kind: "stock", total: wanted.length, rows: shown.map(({ name, available, soldBy, low, href }) => ({ name, available, soldBy, low, href })) });
        return [`${wanted.length} line(s), fewest first; the ${shown.length} shown:`, ...shown.map((l) => l.text)].join("\n");
    },
});

// ── Waiting now ─────────────────────────────────────────────────────────────

const DEAD_CHILD_STATUSES = ["cancelled", "rejected", "refund_failed"];

export const waitingNow = defineHelperTool({
    name: "waiting_now",
    doing: "list",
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
                .is("take_kind", null)
                .eq("is_archived", false)
                .eq("is_test", false);
        const [toConfirm, toSend, later, back, since, { lowProducts }, returnsDesk] = await Promise.all([
            live().eq("status", "new"),
            // The Orders page's «مؤكد» list, which the card opens: returns waiting for their courier are in it.
            live().in("status", ["confirmed", "return_pending"]),
            live().eq("status", "confirmed").gt("scheduled_date", baghdadToday()),
            caller.db
                .from("after_sale_items")
                .select("id, child:orders!after_sale_items_order_id_fkey!inner(status, deleted_at)", { count: "exact", head: true })
                .eq("tenant_id", caller.tenantId)
                .eq("direction", "back")
                .eq("expects_back", true)
                .is("disposition", null)
                .is("child.deleted_at", null)
                .not("child.status", "in", `(${DEAD_CHILD_STATUSES.join(",")})`),
            readInTransitSince(caller.db, caller.tenantId),
            readStock(caller),
            canOpenPage(caller, "/returns"),
        ]);
        for (const { error } of [toConfirm, toSend, later, back]) if (error) throw error;
        const late = stuckOrderIds(since).length;

        const rows = [
            { what: "confirm" as const, count: toConfirm.count ?? 0, href: "/orders?status=new&dates=all" },
            { what: "send" as const, count: toSend.count ?? 0, href: "/orders?status=confirmed&dates=all" },
            { what: "late" as const, count: late, href: STUCK_ORDERS_HREF },
            ...(returnsDesk ? [{ what: "returns" as const, count: back.count ?? 0, href: "/returns" }] : []),
            { what: "stock" as const, count: lowProducts, href: "/products" },
        ];
        card({ kind: "waiting", rows });
        const count = Object.fromEntries(rows.map((r) => [r.what, r.count]));
        return [
            `New orders to confirm: ${count.confirm}`,
            `Confirmed, not sent yet: ${count.send}${later.count ? ` (${later.count} of them set for a later day)` : ""}`,
            `Out with the courier ${STUCK_TRANSIT_DAYS} days or more: ${count.late}`,
            ...(returnsDesk ? [`Pieces that must come back from refunds and exchanges: ${count.returns}`] : []),
            `Products running low: ${count.stock}`,
        ].join("\n");
    },
});

// ── How to ──────────────────────────────────────────────────────────────────

const NO_STEPS = "There are no steps for this here. Say so, and point to the Help button («المساعدة»).";
const NOT_THEIRS = "(This person's account can't do this. Give no steps: say the shop's owner or an admin does it.)";
const ONLY_PLACE = "(Only the place is known. Say where it is, and nothing about how its screen works.)";

export const howTo = defineHelperTool({
    name: "how_to",
    doing: "steps",
    description:
        "How to do something in the app, or where a page or a setting is, with a button that opens it. Pick the topic that is exactly what the person asks about. " +
        "Topics that start with «/», «setting:» or «editor:» only say where a page or a setting is; the others have written steps, so they come first. " +
        "Explain only what the result says. When no topic is about what they ask, don't pick a near one: say you have no steps for it and point to the Help button («المساعدة»).",
    input: z.object({ topic: z.enum(HELPER_TOPICS.map((topic) => topic.id)) }),
    async run({ caller, card, nothing, playApp }, { topic: id }) {
        const topic = HELPER_TOPICS.find((t) => t.id === id);
        if (!topic || (playApp && topic.pays)) {
            nothing();
            return NO_STEPS;
        }
        const { title, steps, href, needs } = topic;
        const theirs = (await canOpenPage(caller, href)) && (!needs || (await memberHasPermission(caller, needs)));
        if (!theirs) return `${title.ar}\n${NOT_THEIRS}`;
        card({ kind: "page", title, href });
        return steps ? `${title.ar}\n${steps.ar}\n(English: ${steps.en})` : `${title.ar} (English: ${title.en})\n${ONLY_PLACE}`;
    },
});
