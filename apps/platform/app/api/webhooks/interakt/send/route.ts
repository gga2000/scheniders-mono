import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireMeteredCaller } from "@/lib/auth/require-metered-caller";
import { scheduleFollowUpAfterConfirmation } from "@/lib/follow-up-schedule";
import { AUTO_SEND_SETTINGS_KEY, parseAutoSendSettings } from "@/lib/auto-send-settings";
import { sendTemplateMessage, TEMPLATE_NAMES } from "@/lib/interakt";
import type { Order } from "@/types/order";
import { flagOrderForWhatsAppFailure, clearWhatsAppFailureFlags } from "@/lib/whatsapp-error-handler";
import { createSupabaseServiceClient, createSupabaseServerClientWithToken } from "@/lib/supabase-server";
import { normalizePhoneForSearch } from "@/lib/order-utils";
import { followUpStamp, senderDisplayName } from "@/lib/follow-up-state";
import { ORDER_READ_COLUMNS } from "@/lib/repositories/order-columns";
import { withFailureReport } from "@/lib/job-monitor";

/**
 * Hand sends per store per hour. The busiest real hour so far was 33
 * (whatsapp_logs, 2026-11-08), so 120 leaves room for bulk sends while bounding
 * what one compromised staff login can spend on the store's WhatsApp bill.
 */
const MANUAL_SENDS_PER_STORE_PER_HOUR = 120;

const sendBodySchema = z.object({
    order: z.object({ id: z.string().uuid() }).passthrough(),
    overridePhone: z.string().trim().min(1).max(32).optional(),
    templateType: z.enum(["confirmation", "reminder", "discount"]).default("confirmation"),
    discountPercent: z.number().int().min(1).max(90).optional(),
    customPrice: z.number().min(0).max(100_000_000).transform(Math.round).optional(),
});

let _supabaseAdmin: ReturnType<typeof createSupabaseServiceClient> | null = null;
const supabaseAdmin = () => (_supabaseAdmin ??= createSupabaseServiceClient());

/**
 * Sends a WhatsApp template for one order.
 *
 * This had no authentication at all, and the middleware matcher excludes
 * `/api`, so nothing else was checking. Anyone who knew the URL could POST an
 * arbitrary `order` with an arbitrary `overridePhone` and make the merchant's
 * verified WhatsApp sender deliver a template to any number in the world, billed
 * to their Interakt account and logged as if staff had sent it.
 *
 * Three things close that, and all three are needed:
 *
 *  1. The caller must be signed in.
 *  2. The order is re-read from the database under that caller's own RLS, using
 *     only the id from the payload. A signed-in user from one tenant could
 *     otherwise post another tenant's order — or an order that never existed —
 *     and the route would have taken the body's word for it.
 *  3. `overridePhone` must be a number already on that order. Without this the
 *     endpoint stays an open relay for anyone with a login, which is a smaller
 *     hole but the same hole.
 */
async function handlePost(request: NextRequest) {
    try {
        // A paid send: only a store member who may edit orders (viewers are
        // refused before anything is charged), metered per store, failing
        // closed when the meter is down.
        const caller = await requireMeteredCaller(request, {
            bucket: "wa-manual-send",
            limit: MANUAL_SENDS_PER_STORE_PER_HOUR,
            windowSeconds: 3600,
            permission: "orders.edit",
        });
        if (!caller.ok) return caller.response;
        const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
        const userClient = createSupabaseServerClientWithToken(token);

        const parsed = sendBodySchema.safeParse(await request.json());
        if (!parsed.success) {
            return NextResponse.json({ success: false, error: "Invalid order data" }, { status: 400 });
        }
        const requestedOrderId = parsed.data.order.id;
        const { overridePhone, templateType, discountPercent, customPrice } = parsed.data;

        // Read under the caller's RLS, so tenant scoping is enforced by the same
        // policy the rest of the app uses rather than re-implemented here.
        const { data: order, error: orderError } = await userClient
            .from("orders")
            .select(ORDER_READ_COLUMNS)
            .eq("id", requestedOrderId)
            .eq("tenant_id", caller.tenantId)
            .maybeSingle<Order>();

        if (orderError || !order || !order.phone) {
            return NextResponse.json(
                { success: false, error: "Order not found" },
                { status: 404 }
            );
        }

        // A test order (the guide's practice orders, the Test button) never
        // messages a real phone.
        if (order.is_test) {
            return NextResponse.json(
                { success: false, error: "Test orders never send WhatsApp messages" },
                { status: 422 }
            );
        }

        // A custom price is a discount: it can never exceed what the order costs.
        if (customPrice !== undefined && customPrice > order.price) {
            return NextResponse.json(
                { success: false, error: "Custom price cannot be higher than the order total" },
                { status: 400 }
            );
        }

        if (overridePhone) {
            const allowed = [order.phone, order.secondary_phone]
                .filter(Boolean)
                .map((p) => normalizePhoneForSearch(p as string));
            if (!allowed.includes(normalizePhoneForSearch(overridePhone))) {
                return NextResponse.json(
                    { success: false, error: "overridePhone must be a number on this order" },
                    { status: 400 }
                );
            }
        }

        // Send the template via Interakt (the shop's paid custom wording when it has one on)
        const result = await sendTemplateMessage(order, templateType, overridePhone, discountPercent, customPrice);
        const templateName = result.templateName ?? TEMPLATE_NAMES[templateType];

        // Log the outbound message to supabase
        try {
            await supabaseAdmin().from("whatsapp_logs").insert({
                order_id: order.order_id,
                order_uuid: order.id,
                tenant_id: order.tenant_id,
                phone: overridePhone || order.phone,
                template_name: templateName,
                direction: "outbound",
                status: result.success ? "sent" : "failed",
                interakt_message_id: result.messageId || null,
                payload: {
                    templateType,
                    discountPercent,
                    customPrice,
                    // What the customer was promised; a tap applies exactly this.
                    offer: result.offer,
                    error: result.error,
                    statusCode: result.statusCode,
                    // Which path sent it, and on whose behalf: without these the
                    // log cannot tell an agent's send from an automatic one.
                    source: "interakt-send",
                    sentByUserId: caller.userId,
                },
            });
        } catch (logErr) {
            console.error("[Interakt Send API] Failed to log outbound message:", logErr);
        }

        if (!result.success) {
            // Flag order for manual review
            await flagOrderForWhatsAppFailure(order.id, result, order.order_id, overridePhone || order.phone);

            return NextResponse.json(
                { success: false, error: result.error || "Failed to send template" },
                { status: 500 }
            );
        }

        // Clear any previous WhatsApp failure flags since this send succeeded
        await clearWhatsAppFailureFlags(order.id);

        // Auto-update order status + increment contact_count atomically
        try {
            const previousStatus = order.status || "new";
            const newContactCount = (order.contact_count || 0) + 1;

            // Update status to "contacted" if not already beyond that stage
            const shouldUpdateStatus = previousStatus !== "contacted" && previousStatus !== "confirmed" && previousStatus !== "cancelled";

            // Who sent it, from the verified token rather than the request body,
            // so the card's sender avatar cannot be forged. Read under the
            // caller's own RLS: a profile they cannot see is not theirs to claim.
            const { data: senderProfile, error: profileError } = await userClient
                .from("user_profiles")
                .select("display_name, avatar_url")
                .eq("id", caller.userId)
                .maybeSingle<{ display_name: string | null; avatar_url: string | null }>();
            if (profileError) {
                // Still attributed — under the account email instead of the display name.
                console.error("[Interakt Send API] Failed to read sender profile:", profileError);
            }
            const senderName = senderDisplayName(senderProfile, caller.email);

            await supabaseAdmin()
                .from("orders")
                .update({
                    ...(shouldUpdateStatus ? { status: "contacted" } : {}),
                    contact_count: newContactCount,
                    last_contacted_at: new Date().toISOString(),
                    updated_at: new Date().toISOString(),
                    ...(senderName
                        ? followUpStamp({ name: senderName, avatar: senderProfile?.avatar_url }, templateType)
                        : {}),
                })
                .eq("id", order.id);

            // A confirmation sent by hand gets the same automatic follow-ups as the
            // automatic one. The follow-up job re-checks everything when it fires.
            if (templateType === "confirmation") {
                const { data: autoSend } = await supabaseAdmin()
                    .from("app_settings")
                    .select("value")
                    .eq("key", AUTO_SEND_SETTINGS_KEY)
                    .eq("tenant_id", order.tenant_id)
                    .maybeSingle();
                if (parseAutoSendSettings(autoSend?.value).enabled) {
                    await scheduleFollowUpAfterConfirmation(order, autoSend?.value);
                }
            }

            // Log status change in order_status_history (only if status changed)
            if (shouldUpdateStatus) {
                await supabaseAdmin().from("order_status_history").insert({
                    order_id: order.id,
                    from_status: previousStatus,
                    to_status: "contacted",
                    changed_by: "whatsapp_bot",
                    tenant_id: order.tenant_id,
                    notes: `تم إرسال قالب ${templateType === 'confirmation' ? 'التأكيد' : templateType === 'reminder' ? 'التذكير' : 'العرض الخاص'} عبر واتساب`,
                });
            }

            console.log(`[Interakt Send API] Order ${order.order_id}: contact_count → ${newContactCount}${shouldUpdateStatus ? `, status: ${previousStatus} → contacted` : ''}`);

        } catch (statusErr) {
            console.error("[Interakt Send API] Failed to update order status:", statusErr);
        }

        return NextResponse.json(
            { success: true, messageId: result.messageId, statusUpdated: true },
            { status: 200 }
        );
    } catch (error) {
        console.error("[Interakt Send API] Error:", error);
        return NextResponse.json(
            { success: false, error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        );
    }
}

export const POST = withFailureReport("webhook-interakt-send", handlePost);
