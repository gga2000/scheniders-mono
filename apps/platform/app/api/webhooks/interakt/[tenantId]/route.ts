import { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { isCustomerInteraction, parseInteraktInbound } from "@/lib/interakt-inbound";
import { handleCustomerReply } from "@/lib/interakt-reply";
import { scopeOfShopAddress } from "@/lib/interakt-scope";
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
 * Routes incoming WhatsApp interactions to the correct tenant's orders: this
 * shop's, or, on the address the shared number posts to, the shop that sent the
 * message (lib/interakt-scope). What a reply does is lib/interakt-reply.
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
        const { data: integration, error: integrationError } = await supabaseAdmin()
            .from("tenant_integrations")
            .select("credentials, is_active")
            .eq("tenant_id", tenantId)
            .eq("provider", "interakt")
            .maybeSingle();
        // A 500 makes Interakt deliver again: refused with a 403, the
        // customer's tap would be lost for good. An address that is not a
        // shop id (22P02) is simply no such shop.
        if (integrationError && integrationError.code !== "22P02") {
            console.error(`[Interakt Webhook] Integration read failed for tenant ${tenantId}:`, integrationError);
            return NextResponse.json({ success: false, error: "Integration read failed" }, { status: 500 });
        }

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
        if (!deliveryStatus && !isCustomerInteraction(webhookType)) {
            return NextResponse.json({ success: true, message: `Type "${webhookType}" acknowledged` });
        }

        // The shared number posts every shop's replies and receipts to one
        // shop's address (this one, when it is the platform's own shop): then
        // the order, not the address, says whose they are.
        const signed = authResult.status === "authenticated";
        const scope = await scopeOfShopAddress(supabaseAdmin(), tenantId, signed);

        if (deliveryStatus) {
            await recordWhatsAppDeliveryReceipt(payload, deliveryStatus, scope);
            return NextResponse.json({ success: true, message: `Status "${webhookType}" logged` });
        }

        const result = await handleCustomerReply(supabaseAdmin(), payload, {
            scope,
            signed,
            typed: webhookType === "message_received",
        });
        return NextResponse.json(result.body, { status: result.status });
    } catch (error) {
        console.error("[Interakt Webhook] Error:", error);
        return NextResponse.json(
            { success: false, error: error instanceof Error ? error.message : "Internal error" },
            { status: 500 }
        );
    }
}

export const POST = withFailureReport("webhook-interakt-tenant", handlePost);
