import * as Sentry from "@sentry/nextjs";
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import type { McpCaller } from "@/lib/mcp/caller";
import { McpToolError, actorName, registerTool, requireWriter } from "@/lib/mcp/tool";
import { PERMISSIONS } from "@/lib/permissions";
import {
    findOrder,
    findOrders,
    governorateInputSchema,
    orderPhone,
    orderRefSchema,
    orderStatusSchema,
    resolveOrderGovernorate,
    stripLeadingGovernorate,
} from "@/lib/mcp/orders";
import { iqd, itemsText, orderLine, statusText } from "@/lib/mcp/format";
import { buildStatusUpdate, keepsReason } from "@/lib/orders/status-update";
import { orderDiscount, pricePatch } from "@/lib/orders/order-total";
import { creditPhone } from "@/lib/customer-credit";
import { readCreditCard, readOrderCredit } from "@/lib/customer-credit-reads";
import { ORDER_READ_COLUMNS } from "@/lib/repositories/order-columns";
import { classifyTransition, resolveStatusForOrder } from "@/lib/order-status-machine";
import { createOrderForTenant } from "@/lib/order-service";
import { DeliverySlotSchema, type DeliverySlot } from "@/lib/orders/delivery-slot";
import type { CreateOrderInput, Order, OrderItem } from "@/types/order";

/** One status change can touch at most this many orders. */
const MAX_BULK_ORDERS = 100;

/** Where the order came from, as the order form's "source" picker offers it. */
const orderSourceSchema = z.enum(["whatsapp", "lightfunnels", "meta", "tiktok", "shop", "telegram", "storefront", "other"]);

/** Statuses whose items can still change: nothing has been handed to a courier. */
const ITEMS_EDITABLE: readonly Order["status"][] = ["new", "contacted", "no_response", "suspended", "confirmed"];
/** Price and discount can also change while the order is with the courier (the courier is told the new COD). */
const MONEY_EDITABLE: readonly Order["status"][] = [...ITEMS_EDITABLE, "in_transit"];

/** A Baghdad calendar day, "YYYY-MM-DD", that exists (2026-02-31 is refused). */
const calendarDaySchema = z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
    .refine((v) => {
        const d = new Date(`${v}T00:00:00Z`);
        return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
    }, "Not a real calendar day");

const scheduledDateField = calendarDaySchema.describe("Postpone the order to this day (YYYY-MM-DD): it is parked in the orders list and held back from shipping until then");
const deliverySlotField = DeliverySlotSchema.describe('When the customer wants the parcel: "morning", "afternoon", "evening", or an exact 24h time like "16:30"');

const orderLineInputSchema = z.object({
    product_id: z.string().uuid(),
    variant_id: z.string().uuid().optional(),
    quantity: z.number().int().min(1).max(1000),
    price: z.number().int().min(0).max(100_000_000).optional().describe("Unit price for this order only; the catalog price when left out"),
});
type OrderLineInput = z.infer<typeof orderLineInputSchema>;

type CatalogRow = { id: string; name: string; short_name: string | null; price: number | null; sku: string | null; image_url: string | null; compare_at_price: number | null };

/**
 * Order lines from catalog products, the way the New order form builds them:
 * the line carries the product's short (internal) name, not the long marketing
 * title, and the catalog price unless a price for this order is given.
 * `existing` lets an edit keep a line's tag colour / open-box flag.
 */
async function buildOrderItems(caller: McpCaller, lines: readonly OrderLineInput[], existing: readonly OrderItem[] = []): Promise<OrderItem[]> {
    const productIds = [...new Set(lines.map((i) => i.product_id))];
    const variantIds = lines.flatMap((i) => (i.variant_id ? [i.variant_id] : []));
    const [productsRes, variantsRes] = await Promise.all([
        caller.db
            .from("products")
            .select("id, name, short_name, price, sku, image_url, compare_at_price, is_archived")
            .eq("tenant_id", caller.tenantId)
            .in("id", productIds),
        variantIds.length === 0
            ? Promise.resolve({ data: [], error: null })
            : caller.db
                  .from("product_variants")
                  .select("id, product_id, name, price, sku, image_url, compare_at_price, is_enabled")
                  .eq("tenant_id", caller.tenantId)
                  .in("id", variantIds),
    ]);
    if (productsRes.error) throw productsRes.error;
    if (variantsRes.error) throw variantsRes.error;
    const products = new Map((productsRes.data ?? []).map((p) => [p.id as string, p as CatalogRow & { is_archived: boolean | null }]));
    const variants = new Map(
        (variantsRes.data ?? []).map((v) => [v.id as string, v as Omit<CatalogRow, "short_name"> & { product_id: string; is_enabled: boolean | null }]),
    );

    const pool = [...existing];
    return lines.map((line) => {
        const product = products.get(line.product_id);
        if (!product || product.is_archived) throw new McpToolError(`Product ${line.product_id} is not in this store's catalog.`);
        const variant = line.variant_id ? variants.get(line.variant_id) : undefined;
        if (line.variant_id && (!variant || variant.product_id !== product.id || variant.is_enabled === false)) {
            throw new McpToolError(`Variant ${line.variant_id} is not an active variant of ${product.name}.`);
        }
        const source = variant ?? product;
        const productName = product.short_name?.trim() || product.name;
        const kept = pool.findIndex((e) => e.product_id === line.product_id && (e.variant_id ?? null) === (line.variant_id ?? null));
        const carried = kept >= 0 ? pool.splice(kept, 1)[0] : undefined;
        return {
            ...(carried ?? {}),
            product_id: product.id,
            ...(variant ? { variant_id: variant.id } : {}),
            name: variant ? `${productName} - ${variant.name}` : productName,
            quantity: line.quantity,
            price: Math.round(line.price ?? source.price ?? product.price ?? 0),
            ...(source.sku ? { sku: source.sku } : {}),
            ...(source.image_url ?? product.image_url ? { image_url: (source.image_url ?? product.image_url) as string } : {}),
            ...(source.compare_at_price ? { compare_at_price: Math.round(source.compare_at_price) } : {}),
        };
    });
}

/**
 * The entry the order's activity timeline reads. Runs after the change has
 * landed, so a failure is reported back as a warning, never as "not changed".
 */
async function logOrderActivity(
    caller: McpCaller,
    action: "order.status_change" | "order.edit" | "order.create",
    order: Pick<Order, "id" | "order_id">,
    details: Record<string, unknown>,
): Promise<string | null> {
    const { error } = await caller.db.from("activity_logs").insert({
        user_id: caller.userId,
        user_email: caller.email,
        tenant_id: caller.tenantId,
        action,
        entity_type: "order",
        entity_id: order.id,
        details: { order_id: order.order_id, source: "claude", ...details },
        user_agent: "claude-mcp",
    });
    if (!error) return null;
    Sentry.captureException(new Error(`MCP order activity log failed: ${error.message}`), { extra: { action } });
    return `activity log entry was not recorded (${error.message})`;
}

type StatusOutcome = { order: Order; result: "changed" | "unchanged"; warning?: string };

/**
 * Change one order's status the way the orders page does: the guarded PATCH
 * (pinned to the version we read), the supplies / QC side effects the trigger
 * does not cover, and the activity log entry. The status-history row is written
 * by the database (trg_log_order_status_change).
 */
async function changeOrderStatus(
    caller: McpCaller,
    order: Order,
    status: Order["status"],
    reason: string | undefined,
): Promise<StatusOutcome> {
    if (order.status === status) return { order, result: "unchanged" };

    const { data, error } = await caller.db
        .from("orders")
        .update(buildStatusUpdate(status, { rejectionReason: reason, changedByName: actorName(caller), keepReason: keepsReason(order) }))
        .eq("tenant_id", caller.tenantId)
        .eq("id", order.id)
        .eq("version", order.version)
        .select(ORDER_READ_COLUMNS)
        .maybeSingle();
    if (error) throw error;
    if (!data) {
        throw new McpToolError(`Order #${order.order_id} changed while Claude was working on it. Open it again and retry.`);
    }

    const logWarning = await logOrderActivity(caller, "order.status_change", order, {
        from_status: order.status,
        to_status: status,
        reason: reason ?? null,
    });

    return {
        order: data as unknown as Order,
        result: "changed",
        warning: logWarning ?? undefined,
    };
}

export function registerOrderWriteTools(server: McpServer): void {
    registerTool(server, {
        name: "update_order_status",
        openWhileLocked: true,
        title: "Change order status",
        kind: "write",
        description:
            "Move one or more orders to a new status, exactly like changing it in the orders page (stock, history and activity log follow). " +
            `Up to ${MAX_BULK_ORDERS} orders. For more than one order, or an unusual change (e.g. new → delivered), the first call only returns a preview; ` +
            "show it to the user and call again with confirm: true once they agree. Give a reason for rejected or cancelled.",
        input: z.object({
            orders: z.array(orderRefSchema).min(1).max(MAX_BULK_ORDERS),
            status: orderStatusSchema,
            reason: z.string().trim().min(1).max(300).optional(),
            confirm: z.boolean().default(false),
        }),
        async run(caller, input) {
            await requireWriter(caller, PERMISSIONS.EDIT_ORDERS);
            const refs = [...new Set(input.orders)];
            const orders = await findOrders(caller, refs);
            // Same rule as the orders page: a return order is delivered as refund_delivered.
            const targetOf = (o: Order) => resolveStatusForOrder(o, input.status);

            const unusual = orders
                .map((o) => ({ o, verdict: classifyTransition(o.status, targetOf(o)) }))
                .filter((x) => x.verdict.kind === "unusual");
            if ((orders.length > 1 || unusual.length > 0) && !input.confirm) {
                return [
                    `Preview — nothing changed yet. ${orders.length} order(s) → ${statusText(input.status)}:`,
                    ...orders.map((o) => `  #${o.order_id}: ${o.status} → ${targetOf(o)}${o.status === targetOf(o) ? " (already)" : ""}${targetOf(o) !== input.status ? " (return order)" : ""}`),
                    ...unusual.map(({ o, verdict }) => `  ⚠ #${o.order_id}: ${verdict.kind === "unusual" ? verdict.reason : ""}`),
                    "Call again with confirm: true to apply.",
                ].join("\n");
            }

            // One at a time, in order: the same row lock the app's bulk path takes.
            const lines: string[] = [];
            let changed = 0;
            for (const order of orders) {
                try {
                    const target = targetOf(order);
                    const outcome = await changeOrderStatus(caller, order, target, input.reason);
                    if (outcome.result === "changed") changed += 1;
                    lines.push(
                        `  #${order.order_id}: ${outcome.result === "changed" ? `${order.status} → ${target}` : "already in that status"}` +
                            (outcome.warning ? ` (warning: ${outcome.warning})` : ""),
                    );
                } catch (err) {
                    if (orders.length === 1) throw err;
                    if (!(err instanceof McpToolError)) Sentry.captureException(err, { extra: { orderId: order.id } });
                    lines.push(`  #${order.order_id}: NOT changed — ${err instanceof McpToolError ? err.message : "unexpected error"}`);
                }
            }
            return [`${changed} of ${orders.length} order(s) moved to ${statusText(input.status)}.`, ...lines].join("\n");
        },
    });

    registerTool(server, {
        name: "update_order",
        openWhileLocked: true,
        title: "Edit an order",
        kind: "write",
        description:
            "Edit an order: customer and delivery details (name, phones, governorate, address, notes, internal notes, delivery fee), where it came from (source), " +
            "when it is scheduled for (scheduled_date; empty string un-schedules), the customer's delivery slot, the gift flag and which number to WhatsApp, " +
            "its items (replaces the whole list; lines use the product's short name and the catalog price unless a price is given), its discount and its price. " +
            "`price` is the items total after discount; when items or discount change it is recomputed unless you give it. Only the fields given are changed. " +
            "Sorry credit the customer used on the order is part of its saved discount: it stays on top of the discount you give. " +
            "Items can change until the order is with the courier; price and discount also while in transit; after that use refund_order or replace_order. " +
            "Changing items, price or discount returns a preview first; call again with confirm: true.",
        input: z
            .object({
                order: orderRefSchema,
                customer_name: z.string().trim().min(1).max(120).optional(),
                phone: z.string().trim().min(7).max(30).optional(),
                secondary_phone: z.string().trim().max(30).optional().describe("Empty string removes it"),
                governorate: governorateInputSchema.optional(),
                address_details: z.string().trim().min(1).max(500).optional(),
                notes: z.string().max(1000).optional(),
                internal_notes: z.string().max(1000).optional(),
                delivery_fee: z.number().int().min(0).max(1_000_000).optional(),
                source: orderSourceSchema.optional(),
                scheduled_date: scheduledDateField.or(z.literal("")).optional().describe("Empty string removes the schedule"),
                delivery_slot: deliverySlotField.or(z.literal("")).optional().describe("Empty string removes the slot"),
                is_gift: z.boolean().optional(),
                whatsapp_contact_slot: z.enum(["primary", "secondary"]).nullable().optional().describe("Which number the customer asked to be contacted on; null clears it"),
                items: z.array(orderLineInputSchema).min(1).max(50).optional().describe("The complete new list of lines, not a delta"),
                discount: z.number().int().min(0).max(100_000_000).optional().describe("The shop's own discount, without the customer's sorry credit"),
                price: z.number().int().min(0).max(100_000_000).optional().describe("Items total after discount, when it differs from the sum of the lines"),
                confirm: z.boolean().default(false).describe("Needed to apply a change to items, price or discount"),
            })
            .refine(
                (v) => Object.keys(v).some((k) => k !== "order" && k !== "confirm" && v[k as keyof typeof v] !== undefined),
                "Give at least one field to change",
            ),
        async run(caller, input) {
            await requireWriter(caller, PERMISSIONS.EDIT_ORDERS);
            const order = await findOrder(caller, input.order);

            const changesItems = input.items !== undefined;
            const changesMoney = changesItems || input.discount !== undefined || input.price !== undefined;
            if (changesItems && !ITEMS_EDITABLE.includes(order.status)) {
                throw new McpToolError(
                    `Order #${order.order_id} is ${order.status}: its items are locked once the courier has it. Use refund_order or replace_order for after-sale changes.`,
                );
            }
            if (changesMoney && !MONEY_EDITABLE.includes(order.status)) {
                throw new McpToolError(
                    `Order #${order.order_id} is ${order.status}: its price is locked. Use refund_order or replace_order for after-sale changes.`,
                );
            }

            if (
                (input.scheduled_date !== undefined || input.delivery_slot !== undefined) &&
                !ITEMS_EDITABLE.includes(order.status)
            ) {
                throw new McpToolError(`Order #${order.order_id} is ${order.status}: it can no longer be scheduled or given a delivery slot.`);
            }

            const next: Partial<Omit<Order, "delivery_slot">> & { delivery_slot?: DeliverySlot | null } = {};
            if (input.customer_name !== undefined) next.customer_name = input.customer_name;
            if (input.phone !== undefined) next.phone = orderPhone(input.phone, "Phone");
            if (input.secondary_phone !== undefined) next.secondary_phone = input.secondary_phone ? orderPhone(input.secondary_phone, "Second phone") : undefined;
            if (input.governorate !== undefined) Object.assign(next, resolveOrderGovernorate(input.governorate));
            if (input.address_details !== undefined) {
                const code = next.governorate_code ?? order.governorate_code;
                next.address_details = code ? stripLeadingGovernorate(input.address_details, code) : input.address_details;
            }
            if (input.notes !== undefined) next.notes = input.notes;
            if (input.internal_notes !== undefined) next.internal_notes = input.internal_notes;
            if (input.delivery_fee !== undefined) next.delivery_fee = input.delivery_fee;
            if (input.source !== undefined) next.source = input.source;
            if (input.scheduled_date !== undefined) next.scheduled_date = input.scheduled_date === "" ? null : input.scheduled_date;
            if (input.delivery_slot !== undefined) next.delivery_slot = input.delivery_slot === "" ? null : input.delivery_slot;
            if (input.is_gift !== undefined) next.is_gift = input.is_gift;
            if (input.whatsapp_contact_slot !== undefined) next.whatsapp_contact_slot = input.whatsapp_contact_slot;

            let credit = 0;
            if (changesMoney) {
                const items = input.items ? await buildOrderItems(caller, input.items, order.items ?? []) : (order.items ?? []);
                const itemsTotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
                const afterSale = Boolean(order.is_return || order.is_replacement);
                const saved = afterSale ? (order.discount_amount ?? 0) : orderDiscount(order);
                if (!afterSale && (order.discount_amount ?? 0) > 0) {
                    credit = Math.min(await readOrderCredit(caller.db, caller.tenantId, order.id), saved, order.discount_amount ?? 0);
                }
                const discount = input.discount ?? saved - credit;
                if (discount > itemsTotal) {
                    throw new McpToolError(`The discount (${iqd(discount)}) is more than the items total (${iqd(itemsTotal)}).`);
                }
                if (changesItems) next.items = items;
                if (input.price !== undefined) {
                    Object.assign(next, pricePatch({ ...order, items }, input.price));
                } else {
                    const whole = Math.min(itemsTotal, discount + credit);
                    if (!afterSale || input.discount !== undefined) next.discount_amount = whole;
                    next.price = itemsTotal - whole;
                }
                credit = Math.min(credit, next.discount_amount ?? order.discount_amount ?? 0);
                if (next.discount_amount === (order.discount_amount ?? 0)) delete next.discount_amount;
            }

            const describe = (key: string, value: unknown): string =>
                key === "items" ? itemsText(value as OrderItem[]) : key === "price" || key === "discount_amount" ? iqd(Number(value)) : String(value ?? "-");
            const changes: Record<string, { from: unknown; to: unknown }> = {};
            const patch: Record<string, unknown> = {};
            for (const [key, to] of Object.entries(next)) {
                const from = order[key as keyof Order];
                const value = to === undefined ? null : to;
                if (JSON.stringify(from ?? null) === JSON.stringify(value)) continue;
                changes[key] = { from: from ?? null, to: value };
                patch[key] = value;
            }
            if (Object.keys(patch).length === 0) return `Order #${order.order_id} already has those values; nothing changed.`;

            const lines = Object.entries(changes).map(([k, c]) => `  ${k}: ${describe(k, c.from)} → ${describe(k, c.to)}`);
            if (credit > 0) lines.push(`  ${iqd(credit)} of the discount is the customer's sorry credit, not the shop's discount`);
            if (changesMoney && !input.confirm) {
                return [
                    `Preview — nothing changed yet. Order #${order.order_id} (${order.status}):`,
                    ...lines,
                    "Call again with confirm: true to apply.",
                ].join("\n");
            }

            const { data, error } = await caller.db
                .from("orders")
                .update(patch)
                .eq("tenant_id", caller.tenantId)
                .eq("id", order.id)
                .eq("version", order.version)
                .select("id")
                .maybeSingle();
            if (error) throw error;
            if (!data) throw new McpToolError(`Order #${order.order_id} changed while Claude was working on it. Open it again and retry.`);

            const logWarning = await logOrderActivity(caller, "order.edit", order, { changes });
            return [`Order #${order.order_id} updated:`, ...lines, ...(logWarning ? [`Warning: ${logWarning}`] : [])].join("\n");
        },
    });

    registerTool(server, {
        name: "add_order_note",
        openWhileLocked: true,
        title: "Add a note to an order",
        kind: "write",
        description: "Add a note to an order's notes thread (visible to the team on the order page).",
        input: z.object({ order: orderRefSchema, note: z.string().trim().min(1).max(2000) }),
        async run(caller, input) {
            await requireWriter(caller, PERMISSIONS.EDIT_ORDERS);
            const order = await findOrder(caller, input.order);
            const { error } = await caller.db.from("order_notes").insert({
                order_id: order.id,
                note: input.note,
                created_by: actorName(caller),
                tenant_id: caller.tenantId,
            });
            if (error) throw error;
            return `Note added to order #${order.order_id}.`;
        },
    });

    registerTool(server, {
        name: "create_order",
        openWhileLocked: true,
        title: "Create an order",
        kind: "write",
        description:
            "Create a COD delivery order, exactly like the New order form: products come from the catalog (use list_products for ids), " +
            "lines carry the product's short name and the catalog price (or the price given for the line), the order starts as confirmed, plan limits and billing apply, and the store's order number is assigned. " +
            "`price` stored = items total minus discount; the delivery fee is separate and defaults to 0 (the store ships free); only set delivery_fee when the user gives one. " +
            "Sorry credit waiting on the customer's number comes off by itself, on top of the discount.",
        input: z.object({
            customer_name: z.string().trim().min(1).max(120),
            phone: z.string().trim().min(7).max(30),
            secondary_phone: z.string().trim().max(30).optional(),
            governorate: governorateInputSchema,
            address_details: z
                .string()
                .trim()
                .min(1)
                .max(500)
                .describe("Address below the governorate: district, area, street, landmark. Do NOT repeat the governorate; it is stored separately."),
            items: z.array(orderLineInputSchema).min(1).max(50),
            source: orderSourceSchema.default("other").describe("Where the order came from (whatsapp, meta, tiktok, telegram, shop, ...)"),
            delivery_fee: z.number().int().min(0).max(1_000_000).default(0),
            discount: z.number().int().min(0).max(100_000_000).default(0),
            notes: z.string().max(1000).optional(),
            scheduled_date: scheduledDateField.optional(),
            delivery_slot: deliverySlotField.optional(),
            is_gift: z.boolean().optional().describe("Mark the order as a gift"),
            confirm: z.boolean().default(false).describe("false returns a preview; true creates the order"),
        }),
        async run(caller, input) {
            await requireWriter(caller, PERMISSIONS.CREATE_ORDERS);
            const gov = resolveOrderGovernorate(input.governorate);
            const addressDetails = stripLeadingGovernorate(input.address_details, gov.governorate_code);
            const phone = orderPhone(input.phone, "Phone");

            const items = await buildOrderItems(caller, input.items);

            const itemsTotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
            if (input.discount > itemsTotal) {
                throw new McpToolError(`The discount (${iqd(input.discount)}) is more than the items total (${iqd(itemsTotal)}).`);
            }
            const number = creditPhone(phone);
            const waiting = number ? (await readCreditCard(caller.db, caller.tenantId, number)).left_iqd : 0;
            const credit = Math.min(waiting, itemsTotal - input.discount);
            const price = itemsTotal - input.discount - credit;
            const summary = [
                `${input.customer_name} | ${phone} | ${gov.city}, ${addressDetails} | source ${input.source}`,
                `Items: ${itemsText(items)}`,
                `Items total ${iqd(itemsTotal)} − discount ${iqd(input.discount)}${credit > 0 ? ` − sorry credit ${iqd(credit)}` : ""} = ${iqd(price)}; delivery ${iqd(input.delivery_fee)}; customer pays ${iqd(price + input.delivery_fee)}`,
                ...(input.scheduled_date ? [`Scheduled for ${input.scheduled_date}`] : []),
                ...(input.delivery_slot ? [`Delivery slot ${input.delivery_slot}`] : []),
                ...(input.is_gift ? ["Gift"] : []),
            ];
            if (!input.confirm) return ["Preview — no order created yet:", ...summary, "Call again with confirm: true to create it."].join("\n");

            const orderData: CreateOrderInput = {
                customer_name: input.customer_name,
                phone,
                secondary_phone: input.secondary_phone ? orderPhone(input.secondary_phone, "Second phone") : undefined,
                city: gov.city,
                governorate_code: gov.governorate_code,
                address_details: addressDetails,
                items,
                price,
                discount_amount: input.discount + credit,
                ...(credit > 0 ? { credit_iqd: credit } : {}),
                delivery_fee: input.delivery_fee,
                status: "confirmed",
                notes: input.notes ?? "",
                internal_notes: "",
                is_shop_order: false,
                is_replacement: false,
                source: input.source,
                ...(input.delivery_slot ? { delivery_slot: input.delivery_slot } : {}),
                ...(input.is_gift ? { is_gift: true } : {}),
                entered_by: caller.userId,
                created_via: "claude",
            };
            // The service behind the New order form's server action, given the
            // store that resolveMcpCaller verified: plan limits, the pause
            // switch, catalog ownership and billing all apply. (The action itself
            // refuses Claude connector tokens, like every app entry point.)
            const result = await createOrderForTenant(orderData, caller.tenantId);
            if (!result.success || !result.data) throw new McpToolError(result.error || "The order was not created.");

            let created = result.data as Order;
            // The create function has no scheduled-date column; set it right
            // after, pinned to the version we just got back.
            let scheduleWarning: string | null = null;
            if (input.scheduled_date) {
                const { data: scheduled, error: scheduleError } = await caller.db
                    .from("orders")
                    .update({ scheduled_date: input.scheduled_date })
                    .eq("tenant_id", caller.tenantId)
                    .eq("id", created.id)
                    .select(ORDER_READ_COLUMNS)
                    .maybeSingle();
                if (scheduleError || !scheduled) {
                    if (scheduleError) Sentry.captureException(scheduleError, { extra: { orderId: created.id } });
                    scheduleWarning = `the order was created but could not be scheduled for ${input.scheduled_date}; use update_order to schedule it`;
                } else {
                    created = scheduled as unknown as Order;
                }
            }
            const logWarning = await logOrderActivity(caller, "order.create", created, {});
            return [
                `Created order #${created.order_id}.`,
                orderLine(created, true),
                ...[result.warning, scheduleWarning, logWarning].filter(Boolean).map((w) => `Warning: ${w}`),
            ].join("\n");
        },
    });
}
