import { after } from "next/server";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import type { CreateOrderInput } from "@/types/order";
import { Order } from "@/lib/supabase";
import { canCreateOrder, type OrderLimitCode } from "@/lib/tenant";
import { isTrialOrdersUsed } from "@/lib/billing/trial-orders";
import { assertNotBlocked, TenantBlockedError } from "@/lib/restrictions";
import { reportOrderError } from "@/lib/order-telemetry";
import { findForeignCatalogRefs, hasQuantityBelowOne } from "@/lib/order-items-tenant";
import { toOmsGovernorateCode } from "@scheniders/shared";
import { isReplayedOrder } from "@/lib/orders/replayed-order";

/**
 * Trusted, server-side order creation.
 *
 * This module is NOT a server action — it is never reachable from the browser.
 * Callers must have already established which tenant the order belongs to:
 *   - `createOrderAction` derives it from the caller's verified session.
 *   - the Telegram webhook derives it from the verified account link.
 *
 * `tenantId` is required: the commercial guards (pause, plan limit, wallet
 * charge, usage) are the reason this path exists, and a nullable tenant made
 * them all skippable.
 */

type SupabaseAdmin = ReturnType<typeof createSupabaseServiceClient>;

export type CreateOrderResult = {
    success: boolean;
    data?: Order;
    error?: string;
    warning?: string;
    /** Set when the plan or billing state blocked the order; the UI words it. */
    limitCode?: OrderLimitCode;
    limitParams?: Record<string, number>;
};

export async function createOrderForTenant(
    orderData: CreateOrderInput,
    tenantId: string,
): Promise<CreateOrderResult> {
    // This runs with the server's own key, past the database's amount checks. A
    // refund or replacement is made from its original order (lib/after-sale/create.ts),
    // which holds the amount to what was sold; the courier pays out what is below zero.
    if (orderData.is_return || orderData.is_replacement || orderData.price < 0 || (orderData.delivery_fee ?? 0) < 0) {
        return { success: false, error: "An order amount cannot be below zero, and a refund is made from its original order." };
    }

    const supabase = createSupabaseServiceClient();

    try {
        // ── 0. Tenant pause guard (admin-issued restrictions) ──
        try {
            await assertNotBlocked(tenantId, "new_orders");
        } catch (err) {
            if (err instanceof TenantBlockedError) {
                return {
                    success: false,
                    error: err.restrictions.reason
                        || "New orders are paused for this account.",
                };
            }
            throw err;
        }

        // A take (stock handed out in person) is not a sale: no plan limit, no
        // wallet charge, no staff alert.
        const isTake = Boolean(orderData.take_kind);

        // ── 1. Check plan limits ──
        let warning: string | undefined;
        if (!isTake) {
            const limitCheck = await canCreateOrder(tenantId);
            if (!limitCheck.allowed) {
                return { success: false, error: limitCheck.reason, limitCode: limitCheck.code, limitParams: limitCheck.params };
            }
            warning = limitCheck.warning;
        }

        // ── 1b. Every line's product / variant must be this tenant's (F-001) ──
        const items = Array.isArray(orderData.items) ? orderData.items : [];
        if (hasQuantityBelowOne(items)) {
            return { success: false, error: "Item quantity must be at least 1." };
        }
        const foreign = await findForeignCatalogRefs(
            async (table, ids) => {
                const { data, error } = await supabase.from(table).select("id, tenant_id").in("id", ids);
                if (error) throw error;
                return data ?? [];
            },
            tenantId,
            items,
        );
        if (foreign.length > 0) {
            return { success: false, error: "One or more items are not products of this store." };
        }

        // ── 2. Create the order ──
        const payload = {
            ...orderData,
            // The order form, voice / screenshot fill and Telegram send only the
            // governorate's Arabic name in `city`. Without the code the order was
            // stored with governorate_code null, so the customers list showed no
            // governorate for every hand-made order (storefront orders carry it).
            governorate_code: orderData.governorate_code || (orderData.city ? toOmsGovernorateCode(orderData.city) : undefined) || null,
            status: orderData.status || "confirmed",
            priority: orderData.priority || "normal",
            payment_status: orderData.payment_status || "cod",
            is_return: orderData.is_return || false,
            is_archived: false,
        };

        // Sorry credit is taken off the customer's number with the order, or not at all.
        const { data, error: insertError } = await supabase
            .rpc(orderData.credit_iqd ? 'create_order_with_credit' : 'create_order_atomic', { _order_data: payload, _tenant_id: tenantId });

        if (insertError) {
            throw insertError;
        }

        // ── 3-4. After the response: usage count and staff WhatsApp alerts ──
        // `after` keeps the function alive until they finish; a bare promise
        // started here could be dropped when the instance froze after the
        // reply, losing the alert with no error anywhere (audit R2 N5).
        // A replayed create (same idempotency key) returns the order made the
        // first time: it was counted and announced then (audit R3-3).
        const replayed = isReplayedOrder(data);
        if (!isTake && !replayed) {
            const created = data as Order | null;
            after(async () => {
                await trackOrderUsage(tenantId, supabase).catch((err) => {
                    reportOrderError(err, { operation: "trackOrderUsage", tenantId });
                });
                // Reads the tenant's staff_alert_numbers settings and fans out the
                // new-order template to each registered phone. Failures are reported
                // but never affect the order.
                if (!created) return;
                try {
                    const { sendNewOrderAlertToStaff } = await import("@/lib/staff-alerts");
                    await sendNewOrderAlertToStaff(created, tenantId);
                } catch (err) {
                    reportOrderError(err, { operation: "staffNewOrderAlert", tenantId });
                }
            });
        }

        return { success: true, data: data as Order, warning };
    } catch (err: unknown) {
        // Extract more detailed error information
        let errorMessage = "Failed to create order";
        if (err instanceof Error) {
            errorMessage = err.message;
        } else if (typeof err === "object" && err !== null) {
            const errorObj = err as Record<string, unknown>;
            if (errorObj.message) {
                errorMessage = String(errorObj.message);
            } else if (errorObj.code) {
                errorMessage = `Database error: ${errorObj.code} - ${errorObj.details || errorObj.hint || 'Unknown error'}`;
            }
        }

        return {
            success: false,
            error: errorMessage,
            ...(isTrialOrdersUsed(err) ? { limitCode: "trial_orders_used" } : {}),
        };
    }
}

// =============================================
// POST-CREATION: count the order in this month's usage.
// Money is not taken here: the one plan (Ali, 9 Nov) charges 55 IQD when an
// order is DELIVERED, in the database (charge_delivered_order trigger), so
// every path that delivers an order bills the same way, exactly once.
// =============================================

export async function trackOrderUsage(tenantId: string, supabase: SupabaseAdmin) {
    const now = new Date();
    const { error } = await supabase.rpc('increment_usage_tracking', {
        _tenant_id: tenantId,
        _year: now.getFullYear(),
        _month: now.getMonth() + 1,
    });
    if (error) reportOrderError(error, { operation: "trackOrderUsage", tenantId });
}
