import { NextRequest, NextResponse } from "next/server";
import {
    INTERAKT_DELIVERY_STATUSES,
    recordWhatsAppDeliveryReceipt,
} from "@/lib/whatsapp-delivery-receipts";
import { env } from "@/lib/env";
import { constantTimeEqual } from "@/lib/webhook-auth";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { isCustomerInteraction, parseInteraktInbound } from "@/lib/interakt-inbound";
import { handleCustomerReply } from "@/lib/interakt-reply";
import type { InteraktScope } from "@/lib/interakt-scope";
import { withFailureReport } from "@/lib/job-monitor";

let _supabaseAdmin: ReturnType<typeof createSupabaseServiceClient> | null = null;
const supabaseAdmin = () => (_supabaseAdmin ??= createSupabaseServiceClient());

/** This address names no shop: only the order says which one a delivery is about. */
const SCOPE: InteraktScope = { kind: "shared", homeTenantId: null };

/**
 * Interakt inbound webhook of the shared number, without a shop in its address.
 *
 * URL: POST /api/webhooks/interakt
 *
 * - "message_received"    a customer wrote, or tapped a quick reply
 * - "message_api_clicked" a customer tapped a template's button
 * - "message_api_*"       delivery receipts
 *
 * What a reply does to the order is lib/interakt-reply, shared with
 * /api/webhooks/interakt/[tenantId], the address the number posts to today.
 */
async function handlePost(request: NextRequest) {
    try {
        // 1. Verify webhook secret — mandatory.
        const webhookSecret = env.INTERAKT_WEBHOOK_SECRET;
        if (!webhookSecret) {
            console.error("[Interakt Webhook] INTERAKT_WEBHOOK_SECRET not configured");
            return NextResponse.json(
                { error: "Webhook receiver not configured" },
                { status: 503 },
            );
        }
        const providedSecret =
            request.headers.get("x-webhook-secret") ||
            request.headers.get("x-interakt-secret");
        if (!providedSecret || !constantTimeEqual(providedSecret, webhookSecret)) {
            console.error("[Interakt Webhook] Secret missing or mismatch:", {
                hasWebhookSecret: !!request.headers.get("x-webhook-secret"),
                hasInteraktSecret: !!request.headers.get("x-interakt-secret"),
            });
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        // 2. Parse payload
        const payload = parseInteraktInbound(await request.json());
        const webhookType = payload.type || payload.eventType || "";

        // 3. Delivery receipts
        const mappedStatus = INTERAKT_DELIVERY_STATUSES[webhookType];
        if (mappedStatus) {
            await recordWhatsAppDeliveryReceipt(payload, mappedStatus, SCOPE);
            return NextResponse.json({ success: true, message: `Delivery status "${webhookType}" logged` });
        }

        // 4. Only customer interactions beyond this point
        if (!isCustomerInteraction(webhookType)) {
            // Record that an unrecognised type arrived: its type only, never the
            // customer's phone, name or message.
            const { error: debugLogError } = await supabaseAdmin().from("whatsapp_logs").insert({
                order_id: "debug",
                phone: "unknown",
                // Not a message of ours: no template.
                template_name: "none",
                direction: "webhook_debug",
                status: webhookType || "unknown_type",
                payload: { type: webhookType || null },
            });
            if (debugLogError) console.warn("[Interakt Webhook] Failed to log unrecognised type:", debugLogError.message);

            return NextResponse.json({ success: true, message: `Webhook type "${webhookType}" acknowledged` });
        }

        // 5. The customer's reply
        const result = await handleCustomerReply(supabaseAdmin(), payload, {
            scope: SCOPE,
            signed: true,
            typed: webhookType === "message_received",
        });
        return NextResponse.json(result.body, { status: result.status });
    } catch (error) {
        console.error("[Interakt Webhook] Error:", error);
        return NextResponse.json(
            {
                success: false,
                error: error instanceof Error ? error.message : "Internal server error",
            },
            { status: 500 }
        );
    }
}

/**
 * Health check / verification endpoint
 */
async function handleGet(_request: Request) {
    return NextResponse.json(
        {
            message: "Interakt WhatsApp Webhook Endpoint",
            method: "POST only",
            status: "active",
        },
        { status: 200 }
    );
}

export const GET = withFailureReport("webhook-interakt GET", handleGet);
export const POST = withFailureReport("webhook-interakt", handlePost);
