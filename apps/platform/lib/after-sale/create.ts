import { z } from "zod";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { memberHasPermission } from "@/lib/auth/member-has-permission";
import { isAdminRole, PERMISSIONS } from "@/lib/permissions";
import { assertNotBlocked, TenantBlockedError } from "@/lib/restrictions";
import { canCreateOrder } from "@/lib/tenant";
import { trackOrderUsage } from "@/lib/order-service";
import { reportOrderError } from "@/lib/order-telemetry";
import { STOCKED_CONDITIONS } from "@/lib/after-sale/intake";

// =============================================
// AFTER-SALE ORDERS (refunds and replacements)
// =============================================

/**
 * What the refund and replacement sheets send. Line amounts are not part of
 * it: create_after_sale_order prices every line from the original order. Staff
 * may set the order's total by hand (`amount`), inside the bounds the database
 * enforces: never more back than the customer paid.
 */
const afterSaleInputSchema = z
    .object({
        /** The save's own id: sent again with the same one, it returns the order the first made. */
        requestId: z.uuid().optional(),
        kind: z.enum(["refund", "replacement"]),
        originalOrderId: z.uuid(),
        lines: z
            .array(
                z.object({
                    originalLine: z.int().min(0),
                    qty: z.int().positive(),
                    expectsBack: z.boolean().default(true),
                }),
            )
            .min(1),
        outLines: z
            .array(
                z.object({
                    productId: z.uuid(),
                    variantId: z.uuid().nullable(),
                    qty: z.int().positive(),
                }),
            )
            .default([]),
        /** Null takes the tenant's default fee. */
        feeKept: z.int().min(0).nullable().default(null),
        chargeFee: z.boolean().default(true),
        reasonId: z.uuid().nullable().default(null),
        reason: z.string().trim().max(200).nullable().default(null),
        notes: z.string().trim().max(1000).nullable().default(null),
        /**
         * The amount staff set by hand, whole IQD; null keeps the worked-out
         * one. A refund: what the customer gets back. A replacement: what the
         * courier collects (below zero: hands to the customer). The database
         * holds it to what the customer paid and what the new items cost.
         */
        amount: z.int().nullable().default(null),
    })
    .refine((v) => v.lines.every((l) => l.expectsBack) || !!v.notes, {
        message: "A note is required when the customer keeps the item",
        path: ["notes"],
    });

export type AfterSaleInput = z.input<typeof afterSaleInputSchema>;

export type AfterSaleResult =
    | { success: true; orderId: string; orderNumber: string }
    | { success: false; error: string };

const tenantAfterSaleSchema = z
    .object({ after_sale: z.object({ refund_courier_note: z.string().trim().min(1) }).partial().optional() })
    .loose();

const createdSchema = z.object({ id: z.uuid(), order_id: z.string() });

/**
 * Who is acting, already proven by the caller: the server action resolves it
 * from the app session, the Claude connector from its own token. `tenantId` is
 * the member's verified active store, never a value from the client.
 */
export type AfterSaleActor = {
    userId: string;
    tenantId: string;
    role: string;
    /** Shown on the order's history; the actor's profile name when absent. */
    actorName?: string;
};

async function actorName(supabase: ReturnType<typeof createSupabaseServiceClient>, actor: AfterSaleActor): Promise<string | null> {
    if (actor.actorName) return actor.actorName;
    const { data: profile } = await supabase.from("user_profiles").select("display_name").eq("id", actor.userId).maybeSingle();
    return (profile as { display_name: string | null } | null)?.display_name ?? null;
}

/** The order an earlier try of this request made, or null when none landed. */
async function savedAfterSaleOrder(
    supabase: ReturnType<typeof createSupabaseServiceClient>,
    tenantId: string,
    requestId: string,
): Promise<AfterSaleResult | null> {
    const { data, error } = await supabase
        .from("write_requests")
        .select("result")
        .eq("tenant_id", tenantId)
        .eq("request_id", requestId)
        .eq("kind", "after_sale_order")
        .maybeSingle();
    if (error) return { success: false, error: error.message };
    if (!data) return null;
    const earlier = createdSchema.parse((data as { result: unknown }).result);
    return { success: true, orderId: earlier.id, orderNumber: earlier.order_id };
}

/**
 * Creates a refund (RTN-) or replacement (RPL-) order from a delivered sale.
 * The service role is used because create_after_sale_order is granted to it
 * only; the function scopes every row to `actor.tenantId`.
 */
export async function createAfterSaleOrder(actor: AfterSaleActor, input: AfterSaleInput): Promise<AfterSaleResult> {
    const { tenantId, role } = actor;
    if (!(await memberHasPermission(actor, PERMISSIONS.CREATE_ORDERS))) {
        return { success: false, error: "You do not have permission to create orders" };
    }

    const parsed = afterSaleInputSchema.safeParse(input);
    if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid request" };
    const req = parsed.data;

    // Letting the customer keep an item pays out with nothing coming back, so
    // only owners and admins may do it.
    if (!req.lines.every((l) => l.expectsBack) && !isAdminRole(role)) {
        return { success: false, error: "Only an owner or admin can refund without a pickup" };
    }

    try {
        await assertNotBlocked(tenantId, "new_orders");
    } catch (e) {
        if (e instanceof TenantBlockedError) return { success: false, error: e.message };
        throw e;
    }

    const supabase = createSupabaseServiceClient();

    // A repeat whose first try landed is answered from it, before the limits:
    // that very order may have been the last one the plan allows.
    if (req.requestId) {
        const earlier = await savedAfterSaleOrder(supabase, tenantId, req.requestId);
        if (earlier) return earlier;
    }

    // Refund and replacement orders count toward the plan and charge the
    // wallet like any other order (Ali, 2026-10-29).
    const limitCheck = await canCreateOrder(tenantId);
    if (!limitCheck.allowed) return { success: false, error: limitCheck.reason ?? "Order limit reached" };

    const [changedBy, { data: tenant, error: tenantError }] = await Promise.all([
        actorName(supabase, actor),
        supabase.from("tenants").select("settings").eq("id", tenantId).maybeSingle(),
    ]);

    // Without it the courier would pay out unchecked, so no order is made yet.
    if (tenantError) throw new Error(tenantError.message);

    // The store's standing instruction to the courier on a pickup (what to
    // check before handing over the money) leads the refund order's notes.
    const settings = tenantAfterSaleSchema.safeParse((tenant as { settings: unknown } | null)?.settings ?? {});
    const courierNote = req.kind === "refund" && req.lines.some((l) => l.expectsBack) && settings.success
        ? settings.data.after_sale?.refund_courier_note ?? null
        : null;
    const notes = [courierNote, req.notes].filter((n): n is string => !!n).join("\n") || null;

    const order = {
        _tenant_id: tenantId,
        _original_order_id: req.originalOrderId,
        _kind: req.kind,
        _lines: req.lines.map((l) => ({ original_line: l.originalLine, qty: l.qty, expects_back: l.expectsBack })),
        _out_lines: req.outLines.map((l) => ({ product_id: l.productId, variant_id: l.variantId, qty: l.qty })),
        _fee_kept: req.feeKept,
        _charge_fee: req.chargeFee,
        _reason_id: req.reasonId,
        _reason: req.reason,
        _notes: notes,
        _changed_by_name: changedBy,
        _set_amount: req.amount,
    };
    const { data, error } = req.requestId
        ? await supabase.rpc("create_after_sale_order_once", { _request_id: req.requestId, ...order })
        : await supabase.rpc("create_after_sale_order", order);
    if (error) return { success: false, error: error.message };

    const created = createdSchema.safeParse(data);
    if (!created.success) return { success: false, error: "The order was created but could not be read back" };

    trackOrderUsage(tenantId, supabase).catch((err) => {
        reportOrderError(err, { operation: "trackOrderUsage", tenantId });
    });
    return { success: true, orderId: created.data.id, orderNumber: created.data.order_id };
}

// =============================================
// RECEIVE AN ITEM THAT CAME BACK
// =============================================

const stockPlaceSchema = z.object({ product_id: z.string().nullish(), variant_id: z.string().nullish() });

/** Whether the product or size a line points at is still there to be counted. */
async function stockPlaceExists(supabase: ReturnType<typeof createSupabaseServiceClient>, tenantId: string, line: unknown): Promise<boolean> {
    const { product_id, variant_id } = stockPlaceSchema.parse(line);
    const id = variant_id ?? product_id;
    if (!id) return false;
    const { data, error } = await supabase
        .from(variant_id ? "product_variants" : "products")
        .select("id")
        .eq("id", id)
        .eq("tenant_id", tenantId)
        .maybeSingle();
    if (error) {
        // The piece is taken in; a failed look must not say that it was not.
        console.error(`[After sale] Stock place ${id} not read:`, error.message);
        return true;
    }
    return data !== null;
}

const receiveInputSchema = z.object({
    itemId: z.uuid(),
    condition: z.enum(["sealed", "opened_usable", "damaged", "missing"]),
    note: z.string().trim().max(500).nullable().default(null),
});

export type ReceiveAfterSaleInput = z.input<typeof receiveInputSchema>;

/**
 * Records what came back on one after-sale line. receive_after_sale_item moves
 * the stock (sealed → stock, opened → open box, damaged → written off,
 * missing → not returned); this only decides who may call it. `counted` is
 * false when the piece should be in the stock and its product or size is gone.
 */
export async function receiveAfterSaleItem(
    actor: AfterSaleActor,
    input: ReceiveAfterSaleInput,
): Promise<{ success: true; counted: boolean } | { success: false; error: string }> {
    const { tenantId } = actor;
    if (!(await memberHasPermission(actor, PERMISSIONS.EDIT_ORDERS))) {
        return { success: false, error: "You do not have permission to receive returns" };
    }

    const parsed = receiveInputSchema.safeParse(input);
    if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid request" };

    const supabase = createSupabaseServiceClient();

    const { data, error } = await supabase.rpc("receive_after_sale_item", {
        _tenant_id: tenantId,
        _item_id: parsed.data.itemId,
        _condition: parsed.data.condition,
        _note: parsed.data.note,
        _received_by: await actorName(supabase, actor),
    });
    if (error) return { success: false, error: error.message };
    const counted = !STOCKED_CONDITIONS.includes(parsed.data.condition) || (await stockPlaceExists(supabase, tenantId, data));
    return { success: true, counted };
}

const undoReceiveInputSchema = z.object({ itemId: z.uuid() });

export type UndoReceiveAfterSaleInput = z.input<typeof undoReceiveInputSchema>;

/**
 * A line taken in by mistake waits again. undo_receive_after_sale_item takes
 * its pieces back out of the stock and knows no limits of its own, so this
 * decides who may call it: whoever may take a piece in.
 */
export async function undoReceiveAfterSaleItem(
    actor: AfterSaleActor,
    input: UndoReceiveAfterSaleInput,
): Promise<{ success: true } | { success: false; error: string }> {
    if (!(await memberHasPermission(actor, PERMISSIONS.EDIT_ORDERS))) {
        return { success: false, error: "You do not have permission to receive returns" };
    }

    const parsed = undoReceiveInputSchema.safeParse(input);
    if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid request" };

    const supabase = createSupabaseServiceClient();

    const { error } = await supabase.rpc("undo_receive_after_sale_item", {
        _tenant_id: actor.tenantId,
        _item_id: parsed.data.itemId,
        _undone_by: await actorName(supabase, actor),
    });
    if (error) return { success: false, error: error.message };
    return { success: true };
}
