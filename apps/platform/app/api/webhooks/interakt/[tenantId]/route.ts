import { NextRequest, NextResponse } from "next/server";
import { ORDER_TEMPLATES } from "@scheniders/shared/whatsapp-templates";
import { formatPhoneToStandard } from "@/lib/order-utils";
import { postgrestQuoted } from "@/lib/order-server-search";
import { env } from "@/lib/env";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { acceptWhatsAppOffer } from "@/lib/whatsapp-offer";
import {
    acceptsOffer,
    extractCallbackData,
    extractPhone,
    extractResponseText,
    matchResponse,
    parseInteraktInbound,
} from "@/lib/interakt-inbound";
import {
    enforceWebhookAuth,
    resolveWebhookAuthMode,
    verifyWebhookAuth,
} from "@/lib/webhook-auth";
import {
    INTERAKT_DELIVERY_STATUSES,
    recordWhatsAppDeliveryReceipt,
} from "@/lib/whatsapp-delivery-receipts";
import { withFailureReport } from "@/lib/job-monitor";

/**
 * Tenant-specific Interakt Webhook Endpoint
 * URL: POST /api/webhooks/interakt/[tenantId]
 *
 * Routes incoming WhatsApp interactions to the correct tenant's orders.
 */

let _supabaseAdmin: ReturnType<typeof createSupabaseServiceClient> | null = null;
const supabaseAdmin = () => (_supabaseAdmin ??= createSupabaseServiceClient());

async function handlePost(
    request: NextRequest,
    { params }: { params: Promise<{ tenantId: string }> }
) {
    const { tenantId } = await params;

    try {
        // Validate tenant has active Interakt integration
        const { data: integration } = await supabaseAdmin()
            .from("tenant_integrations")
            .select("credentials, is_active")
            .eq("tenant_id", tenantId)
            .eq("provider", "interakt")
            .single();

        if (!integration?.is_active) {
            return NextResponse.json({ error: "Integration not active" }, { status: 403 });
        }

        // Authenticate. The tenant's `credentials.webhook_secret` is both the
        // Interakt "Secret Key" (Interakt signs every delivery with it as
        // `Interakt-Signature: sha256=<hex HMAC of the body>`) and the shared
        // secret accepted from a header or `?token=`. Missing credentials are
        // processed-and-logged in monitor mode and refused in enforce mode; a
        // wrong one is refused in both. See lib/webhook-auth.ts.
        const credentials = integration.credentials as Record<string, unknown> | null;
        const webhookSecret =
            typeof credentials?.webhook_secret === "string" && credentials.webhook_secret
                ? credentials.webhook_secret
                : undefined;
        const rawBody = await request.text();
        const authResult = verifyWebhookAuth(
            { headers: request.headers, url: request.url, rawBody },
            {
                sharedSecret: webhookSecret,
                secretHeaders: ["x-webhook-secret", "x-interakt-secret"],
                hmac: {
                    header: "interakt-signature",
                    secret: webhookSecret,
                    encoding: "hex",
                    prefix: "sha256=",
                    acceptReserializedBody: true,
                },
            },
        );
        const authMode = resolveWebhookAuthMode(env.INTERAKT_WEBHOOK_AUTH_MODE, env.WEBHOOK_AUTH_MODE);
        const denied = enforceWebhookAuth(`/api/webhooks/interakt/${tenantId}`, request, authResult, authMode);
        if (denied) return denied;

        let parsed: unknown;
        try {
            parsed = JSON.parse(rawBody);
        } catch {
            return NextResponse.json({ error: "Body is not valid JSON" }, { status: 400 });
        }
        const payload = parseInteraktInbound(parsed);
        const webhookType = payload.type || payload.eventType || "";

        // Delivery status events. OBS-3: this branch answered "logged" and wrote
        // nothing, which is why WhatsApp receipts stop dead at 2026-06-01 in the
        // data — the traffic moved to this endpoint and every delivered, read
        // and failed receipt since has been discarded.
        const deliveryStatus = INTERAKT_DELIVERY_STATUSES[webhookType];
        if (deliveryStatus) {
            await recordWhatsAppDeliveryReceipt(payload, deliveryStatus, tenantId);
            return NextResponse.json({ success: true, message: `Status "${webhookType}" logged` });
        }

        if (webhookType !== "message_received" && webhookType !== "message_api_clicked" &&
            !webhookType.toLowerCase().includes("button") && !webhookType.toLowerCase().includes("click")) {
            return NextResponse.json({ success: true, message: `Type "${webhookType}" acknowledged` });
        }

        const responseText = extractResponseText(payload.data);
        if (!responseText) {
            return NextResponse.json({ success: true, message: "No actionable text" });
        }

        const action = matchResponse(responseText);
        if (!action) {
            // Signed deliveries only: an unsigned body can name any phone, and
            // its words would land on a real customer's order card.
            if (authResult.status === "authenticated") {
                await saveCustomerReply(tenantId, payload, responseText, webhookType === "message_received" ? "text" : "received");
            }
            return NextResponse.json({ success: true, message: "Manual handling required" });
        }

        // Find order scoped to this tenant
        const callbackData = extractCallbackData(payload.data);
        const phone = extractPhone(payload.data);

        let order: { id: string; order_id: string; status: string } | null = null;
        let matchedBy: "callback" | "phone" | null = null;

        if (callbackData) {
            const { data } = await supabaseAdmin()
                .from("orders").select("id, order_id, status")
                .eq("id", callbackData).eq("tenant_id", tenantId).single();
            order = data;
            if (order) matchedBy = "callback";
        }

        if (!order && phone) {
            const standardPhone = formatPhoneToStandard(phone);
            const { data } = await supabaseAdmin()
                .from("orders").select("id, order_id, status")
                .eq("status", "contacted").eq("tenant_id", tenantId)
                .or(`phone.eq.${postgrestQuoted(standardPhone)},phone.eq.${postgrestQuoted(phone)}`)
                .order("created_at", { ascending: false }).limit(1).single();
            order = data;
            if (order) matchedBy = "phone";
        }

        // Until the store's Interakt key is saved these replies are unsigned.
        // An unsigned reply matched only by phone is the forgeable case (the
        // phone and store id are all it takes); this line measures how often
        // real replies need the phone fallback before unsigned ones are
        // limited to the callback match.
        console.info(JSON.stringify({
            event: "interakt_reply_match",
            tenant_id: tenantId,
            matched_by: matchedBy,
            had_callback: Boolean(callbackData),
            signed: authResult.status === "authenticated",
        }));

        if (!order) {
            return NextResponse.json({ success: false, error: "No matching order" }, { status: 404 });
        }

        // A yes to a discount offer also carries the offer's price.
        if (acceptsOffer(responseText)) {
            const taken = await acceptWhatsAppOffer(supabaseAdmin(), { order, tenantId, phone, payload });
            return NextResponse.json({
                success: true,
                message: taken.outcome ? `Offer on ${order.order_id}: ${taken.outcome}` : "Offer was already handled",
                order_id: order.order_id,
                ...(taken.confirmed ? { new_status: "confirmed" } : {}),
            });
        }

        if (order.status !== "contacted") {
            return NextResponse.json({ success: true, message: `Order already "${order.status}"` });
        }

        // Only while the order is still `contacted`: a second tap, or staff moving
        // the order on since it was read, must not be overwritten by this reply.
        const { data: moved, error: updateError } = await supabaseAdmin().from("orders").update({
            status: action,
            updated_at: new Date().toISOString(),
            ...(action === "cancelled" ? { cancelled_at: new Date().toISOString() } : {}),
        }).eq("id", order.id).eq("tenant_id", tenantId).eq("status", "contacted").select("id");
        if (updateError) {
            console.error("[Interakt Webhook] Failed to update order:", updateError.message);
            return NextResponse.json({ success: false, error: "Order update failed" }, { status: 500 });
        }
        if (!moved || moved.length === 0) {
            return NextResponse.json({ success: true, message: "Order was already handled" });
        }

        await supabaseAdmin().from("order_status_history").insert({
            order_id: order.id,
            from_status: "contacted",
            to_status: action,
            changed_by: "whatsapp_bot",
            tenant_id: tenantId,
        });

        // Record what the customer actually said.
        //
        // This route never wrote to whatsapp_logs at all. It confirms the order
        // correctly — that has always worked — but since Interakt moved to the
        // per-tenant URL there has been no `inbound` row since 2026-06-01, while
        // 1,017 were recorded before it. So the reply that moved an order is not
        // recoverable, and the OBS-3 WhatsApp views, which read this table,
        // undercount every customer reply.
        //
        // Non-critical: a logging failure must never cost the order update that
        // already succeeded above.
        try {
            await supabaseAdmin().from("whatsapp_logs").insert({
                order_id: order.order_id,
                order_uuid: order.id,
                tenant_id: tenantId,
                phone: phone || "unknown",
                // The reply answers an order message; logged under today's name.
                template_name: ORDER_TEMPLATES.confirmation,
                direction: "inbound",
                status: "received",
                payload: payload as unknown as Record<string, unknown>,
            });
        } catch (logErr) {
            console.warn("[Interakt Webhook] Failed to log inbound message:", logErr);
        }

        return NextResponse.json({
            success: true,
            message: `Order ${order.order_id} updated to ${action}`,
            order_id: order.order_id,
            new_status: action,
        });
    } catch (error) {
        console.error("[Interakt Webhook] Error:", error);
        return NextResponse.json(
            { success: false, error: error instanceof Error ? error.message : "Internal error" },
            { status: 500 }
        );
    }
}

/** How far back a typed reply is matched to the customer's latest order by phone. */
const REPLY_MATCH_DAYS = 14;
/** Longest typed reply kept; WhatsApp allows 4,096 characters. */
const REPLY_MAX_CHARS = 1000;

/**
 * A reply that neither confirms nor cancels (the customer typed "I want to
 * change the address", or pressed another button) used to be dropped here, so
 * nobody saw it. It is saved on the customer's order as an `inbound` row
 * (status "text" when typed) for the order card's WhatsApp strip. It never
 * changes the order. Interakt can deliver the same event twice, so a message
 * id already saved is skipped.
 */
async function saveCustomerReply(
    tenantId: string,
    payload: ReturnType<typeof parseInteraktInbound>,
    replyText: string,
    status: "text" | "received",
): Promise<void> {
    try {
        const db = supabaseAdmin();
        const callbackData = extractCallbackData(payload.data);
        const phone = extractPhone(payload.data);
        const messageId = payload.data?.message?.id ?? payload.data?.msg?.id ?? null;

        let order: { id: string; order_id: string } | null = null;
        if (callbackData) {
            const { data } = await db.from("orders").select("id, order_id")
                .eq("id", callbackData).eq("tenant_id", tenantId).is("deleted_at", null).maybeSingle();
            order = data;
        }
        if (!order && phone) {
            const standardPhone = formatPhoneToStandard(phone);
            const since = new Date(Date.now() - REPLY_MATCH_DAYS * 24 * 3_600_000).toISOString();
            const { data } = await db.from("orders").select("id, order_id")
                .eq("tenant_id", tenantId).is("deleted_at", null).neq("status", "pending_checkout").gte("created_at", since)
                .or(`phone.eq.${postgrestQuoted(standardPhone)},phone.eq.${postgrestQuoted(phone)}`)
                .order("created_at", { ascending: false }).limit(1).maybeSingle();
            order = data;
        }
        if (!order) return;

        if (messageId) {
            const { data: seen } = await db.from("whatsapp_logs").select("id")
                .eq("tenant_id", tenantId).eq("order_uuid", order.id).eq("direction", "inbound").eq("interakt_message_id", messageId)
                .limit(1);
            if (seen && seen.length > 0) return;
        }

        const { error } = await db.from("whatsapp_logs").insert({
            order_id: order.order_id,
            order_uuid: order.id,
            tenant_id: tenantId,
            phone: phone || "unknown",
            template_name: "customer_reply",
            direction: "inbound",
            status,
            interakt_message_id: messageId,
            payload: { ...payload, reply_text: replyText.slice(0, REPLY_MAX_CHARS) } as unknown as Record<string, unknown>,
        });
        if (error) console.warn("[Interakt Webhook] Failed to save the customer's reply:", error.message);
    } catch (err) {
        // The reply is a record for the card; failing it must not make Interakt retry.
        console.warn("[Interakt Webhook] Failed to save the customer's reply:", err);
    }
}

export const POST = withFailureReport("webhook-interakt-tenant", handlePost);
