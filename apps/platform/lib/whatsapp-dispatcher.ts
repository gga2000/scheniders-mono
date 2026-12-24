/**
 * whatsapp-dispatcher.ts
 *
 * Dispatches WhatsApp template messages (confirmation / reminder / discount)
 * via Interakt for a given order.
 *
 * IMPORTANT: this runs the dispatch logic IN-PROCESS. It used to fire an
 * internal HTTP fetch to /api/webhooks/interakt/dispatch-event, but that
 * self-call depended on NEXT_PUBLIC_SITE_URL and broke silently whenever it
 * was missing (fell back to the protected VERCEL_URL → 401 → no send, no log).
 * Calling the logic directly removes that whole class of failure.
 */

import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { sendTemplateMessage, TEMPLATE_NAMES, type TemplateType } from "@/lib/interakt";
import { flagOrderForWhatsAppFailure, clearWhatsAppFailureFlags } from "@/lib/whatsapp-error-handler";
import type { Order } from "@/types/order";
import { automationFollowUpStamp } from "@/lib/follow-up-state";
import { ORDER_READ_COLUMNS } from "@/lib/repositories/order-columns";
import { scheduleFollowUpAfterConfirmation } from "@/lib/follow-up-schedule";
import { AUTO_SEND_SETTINGS_KEY, parseAutoSendSettings } from "@/lib/auto-send-settings";
import { shopHasFeature } from "@/lib/plan-gate";

let _admin: ReturnType<typeof createSupabaseServiceClient> | null = null;
const admin = () => (_admin ??= createSupabaseServiceClient());

export interface DispatchWhatsAppParams {
    orderId: string;
    templateType?: TemplateType;
    overridePhone?: string;
}

export interface DispatchWhatsAppResult {
    success: boolean;
    /** Order id did not resolve to a row. */
    notFound?: boolean;
    /** Auto-send is disabled, or the order is a test; nothing was attempted. */
    skipped?: boolean;
    error?: string;
    messageId?: string;
}

/**
 * Send a WhatsApp template for an order and record the outcome. Honors the
 * `whatsapp_auto_send` toggle, logs to `whatsapp_logs`, flags failures for
 * manual review, mirrors to the secondary phone, and advances the order to
 * "contacted". Never throws — always returns a structured result.
 */
export async function dispatchWhatsAppEvent({
    orderId,
    templateType = "confirmation",
    overridePhone,
}: DispatchWhatsAppParams): Promise<DispatchWhatsAppResult> {
    if (!orderId) return { success: false, error: "Missing orderId" };

    const supabaseAdmin = admin();

    // 1. Fetch the order details
    const { data: orderData, error: fetchError } = await supabaseAdmin
        .from("orders")
        .select(ORDER_READ_COLUMNS)
        .eq("id", orderId)
        .single();

    if (fetchError || !orderData) {
        console.error("[WhatsApp Dispatcher] Failed to fetch order:", fetchError);
        return { success: false, notFound: true, error: "Order not found" };
    }

    const order = orderData as Order;

    // A test order never messages a real phone.
    if (order.is_test) return { success: true, skipped: true };

    // 2. Automatic WhatsApp is a Team tool: on Start the merchant confirms by hand.
    // An order with no shop has no plan to send under.
    if (!order.tenant_id) return { success: true, skipped: true };
    const plan = await shopHasFeature(supabaseAdmin, order.tenant_id, "whatsapp.auto");
    if (!plan.ok) return { success: false, error: plan.error };
    if (!plan.allowed) {
        console.log(`[WhatsApp Dispatcher] Skipping order ${orderId}: the shop's plan has no automatic WhatsApp.`);
        return { success: true, skipped: true };
    }

    // 3. Check the shop's automatic sending: the main switch, then this message's own
    const { data: settings } = await supabaseAdmin
        .from("app_settings")
        .select("value")
        .eq("key", AUTO_SEND_SETTINGS_KEY)
        .eq("tenant_id", order.tenant_id)
        .maybeSingle();

    const autoSend = parseAutoSendSettings(settings?.value);
    if (!autoSend.enabled) {
        console.log(`[WhatsApp Dispatcher] Skipping order ${orderId} because whatsapp_auto_send is disabled.`);
        return { success: true, skipped: true };
    }
    if (templateType === "confirmation" && !autoSend.confirmation_enabled) {
        console.log(`[WhatsApp Dispatcher] Skipping order ${orderId}: the shop switched the automatic confirmation off.`);
        return { success: true, skipped: true };
    }

    // 4. Send the template (the shop's paid custom wording when it has one on)
    console.log(`[WhatsApp Dispatcher] Sending ${templateType} for order ${orderId}...`);
    const result = await sendTemplateMessage(order, templateType, overridePhone);
    const templateName = result.templateName ?? TEMPLATE_NAMES[templateType];

    // 5. Log the action
    try {
        await supabaseAdmin.from("whatsapp_logs").insert({
            order_id: order.order_id,
            order_uuid: order.id,
            // OBS-3: omitted, so 155 of these rows were invisible to the tenant
            // that owns them — whatsapp_logs is tenant-scoped by RLS.
            tenant_id: order.tenant_id ?? null,
            phone: overridePhone || order.phone,
            template_name: templateName,
            direction: "outbound",
            status: result.success ? "sent" : "failed",
            interakt_message_id: result.messageId || null,
            payload: {
                templateType,
                offer: result.offer,
                error: result.error,
                // OBS-3: the provider's response used to arrive here inside
                // `error` even on success. It has its own field now.
                response: result.raw,
                statusCode: result.statusCode,
                source: "dispatch-event",
            },
        });
    } catch (logErr) {
        console.error("[WhatsApp Dispatcher] Failed to log to whatsapp_logs:", logErr);
    }

    if (!result.success) {
        console.error(`[WhatsApp Dispatcher] Failed to send Interakt msg for order ${orderId}:`, result.error);
        await flagOrderForWhatsAppFailure(order.id, result, order.order_id, overridePhone || order.phone);
        return { success: false, error: result.error };
    }

    // 5b. Also send to secondary phone if present and different from primary
    if (order.secondary_phone && order.secondary_phone !== order.phone) {
        try {
            console.log(`[WhatsApp Dispatcher] Sending ${templateType} to secondary phone for order ${orderId}...`);
            const secondaryResult = await sendTemplateMessage(order, templateType, order.secondary_phone);

            await supabaseAdmin.from("whatsapp_logs").insert({
                order_id: order.order_id,
                order_uuid: order.id,
                tenant_id: order.tenant_id ?? null,
                phone: order.secondary_phone,
                template_name: secondaryResult.templateName ?? templateName,
                direction: "outbound",
                status: secondaryResult.success ? "sent" : "failed",
                interakt_message_id: secondaryResult.messageId || null,
                payload: {
                    templateType,
                    offer: secondaryResult.offer,
                    error: secondaryResult.error,
                    statusCode: secondaryResult.statusCode,
                    source: "dispatch-event-secondary",
                },
            });

            if (!secondaryResult.success) {
                console.warn(`[WhatsApp Dispatcher] Failed to send to secondary phone for order ${orderId}:`, secondaryResult.error);
            }
        } catch (secErr) {
            console.error("[WhatsApp Dispatcher] Error sending to secondary phone:", secErr);
        }
    }

    // Clear any previous WhatsApp failure flags since primary send succeeded
    await clearWhatsAppFailureFlags(order.id);

    // 6. Auto-update order status + increment contact_count
    const previousStatus = order.status || "new";
    const newContactCount = (order.contact_count || 0) + 1;
    const shouldUpdateStatus = previousStatus !== "contacted" && previousStatus !== "confirmed" && previousStatus !== "cancelled";

    await supabaseAdmin
        .from("orders")
        .update({
            ...(shouldUpdateStatus ? { status: "contacted" } : {}),
            contact_count: newContactCount,
            last_contacted_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            // Only automation reaches this function (the store order's
            // immediate confirmation), so the card shows the bot rather than a
            // contacted order with nobody behind it.
            ...automationFollowUpStamp(templateType),
        })
        .eq("id", order.id);

    if (shouldUpdateStatus) {
        await supabaseAdmin.from("order_status_history").insert({
            order_id: order.id,
            from_status: previousStatus,
            to_status: "contacted",
            changed_by: "whatsapp_bot",
            notes: `تم إرسال قالب التأكيد عبر واتساب تلقائياً`,
            // order_status_history is tenant-scoped by RLS; without this the
            // bot's timeline entry is invisible to the merchant (NEW-P1-17).
            tenant_id: order.tenant_id,
        });
    }

    // The confirmation is out: queue what follows it (held to the store's window).
    if (templateType === "confirmation") {
        await scheduleFollowUpAfterConfirmation(order, settings?.value);
    }

    console.log(`[WhatsApp Dispatcher] Successfully processed order ${orderId}.`);
    return { success: true, messageId: result.messageId };
}

/**
 * Fire the immediate order-confirmation send. Called from the storefront-order
 * webhook right after an order is created. Runs in-process and never throws to
 * its caller — failures are logged so the webhook response is unaffected.
 */
export async function triggerImmediateConfirmation(orderId: string, phone?: string) {
    if (!orderId) return;

    console.log(`[WhatsApp Dispatcher] Dispatching confirmation in-process for order ${orderId}...`);

    try {
        const result = await dispatchWhatsAppEvent({
            orderId,
            templateType: "confirmation",
            overridePhone: phone,
        });

        if (!result.success && !result.skipped) {
            console.error(`[WhatsApp Dispatcher] In-process confirmation failed for order ${orderId}:`, result.error);
        }
    } catch (err) {
        console.error(`[WhatsApp Dispatcher] Failed to dispatch confirmation for order ${orderId}:`, err);
    }
}
