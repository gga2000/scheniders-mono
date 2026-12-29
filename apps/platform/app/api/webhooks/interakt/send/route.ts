import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireMeteredCaller } from "@/lib/auth/require-metered-caller";
import { scheduleFollowUpAfterConfirmation } from "@/lib/follow-up-schedule";
import { AUTO_SEND_SETTINGS_KEY, parseAutoSendSettings } from "@/lib/auto-send-settings";
import { nothingToDiscount, sendTemplateMessage, TEMPLATE_NAMES, type SendTemplateResult } from "@/lib/interakt";
import { recordContactOnOrder } from "@/lib/whatsapp-dispatcher";
import type { Order } from "@/types/order";
import { flagOrderForWhatsAppFailure, clearWhatsAppFailureFlags } from "@/lib/whatsapp-error-handler";
import { createSupabaseServiceClient, createSupabaseServerClientWithToken } from "@/lib/supabase-server";
import { normalizePhoneForSearch } from "@/lib/order-utils";
import { followUpStamp, senderDisplayName, type FollowUpKind } from "@/lib/follow-up-state";
import { ORDER_READ_COLUMNS } from "@/lib/repositories/order-columns";
import { withFailureReport } from "@/lib/job-monitor";
import { writeOrReport } from "@/lib/write-or-report";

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

/** A claim this fresh belongs to a send that is still running (the automatic one has 60 s to finish). */
const CLAIM_RUNNING_MS = 60_000;

/** Take a new order's one confirmation (orders.confirmation_dispatched_at), unless another send holds it right now. */
async function claimConfirmation(order: Order): Promise<{ ok: true; at: string } | { ok: false }> {
    const held = order.confirmation_dispatched_at ?? null;
    if (held && Date.now() - Date.parse(held) < CLAIM_RUNNING_MS) return { ok: false };
    const at = new Date().toISOString();
    const mine = supabaseAdmin()
        .from("orders")
        .update({ confirmation_dispatched_at: at })
        .eq("id", order.id)
        .eq("tenant_id", order.tenant_id);
    // Only over the value read above: a claim taken since then wins.
    const { data, error } = await (held ? mine.eq("confirmation_dispatched_at", held) : mine.is("confirmation_dispatched_at", null)).select("id");
    if (error) throw new Error(`Could not claim the confirmation: ${error.message}`);
    return data && data.length > 0 ? { ok: true, at } : { ok: false };
}

/** Nothing went out: free the claim so the next try, by hand or automatic, can send. */
async function releaseConfirmation(order: Order, at: string): Promise<void> {
    const { error } = await supabaseAdmin()
        .from("orders")
        .update({ confirmation_dispatched_at: null })
        .eq("id", order.id)
        .eq("tenant_id", order.tenant_id)
        .eq("confirmation_dispatched_at", at);
    if (error) console.error(`[Interakt Send API] Failed to free the confirmation of order ${order.order_id}:`, error.message);
}

/**
 * Every other hand send counts itself on the order before it goes out, over the
 * count it read, exactly like the automatic one (cron/auto-follow-up): of two
 * people, or a person and the job, pressing at once, one sends.
 */
async function claimContact(order: Order, templateType: FollowUpKind, toSecondPhone: boolean): Promise<{ release: () => Promise<void> } | null> {
    // The same message to the order's second number is a new send, not a repeat.
    const sentAt = !toSecondPhone && order.last_followup_type === templateType && order.last_followup_at ? Date.parse(order.last_followup_at) : 0;
    if (Date.now() - sentAt < CLAIM_RUNNING_MS) return null;
    const before = order.contact_count ?? null;
    const claimed = (before ?? 0) + 1;
    const mine = supabaseAdmin()
        .from("orders")
        .update({ contact_count: claimed, last_contacted_at: new Date().toISOString() })
        .eq("id", order.id)
        .eq("tenant_id", order.tenant_id);
    const { data, error } = await (before === null ? mine.is("contact_count", null) : mine.eq("contact_count", before)).select("id");
    if (error) throw new Error(`Could not claim the ${templateType}: ${error.message}`);
    if (!data || data.length === 0) return null;
    return {
        release: async () => {
            await writeOrReport(
                supabaseAdmin()
                    .from("orders")
                    .update({ contact_count: before, last_contacted_at: order.last_contacted_at ?? null })
                    .eq("id", order.id)
                    .eq("tenant_id", order.tenant_id)
                    .eq("contact_count", claimed),
                `${templateType} claim release of order ${order.id}`,
            );
        },
    };
}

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

        // Trashed and archived orders are closed: a message would ask the
        // customer to confirm an order nobody will send.
        if (order.deleted_at || order.is_archived) {
            return NextResponse.json(
                { success: false, error: "This order is in the trash or the archive. Bring it back before you message the customer" },
                { status: 422 }
            );
        }

        if (templateType === "discount" && nothingToDiscount(order)) {
            return NextResponse.json(
                { success: false, error: "This order has no price left to discount" },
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

        // A new order's confirmation goes once, by hand or automatically
        // (webhooks/storefront-order): both take the same claim first.
        const claim = templateType === "confirmation" && order.status === "new" ? await claimConfirmation(order) : null;
        if (claim && !claim.ok) {
            return NextResponse.json(
                { success: false, error: "The confirmation is already being sent. Wait a minute and check the order" },
                { status: 409 }
            );
        }

        const toSecondPhone = !!overridePhone && normalizePhoneForSearch(overridePhone) !== normalizePhoneForSearch(order.phone);
        const contact = claim ? null : await claimContact(order, templateType, toSecondPhone);
        if (!claim && !contact) {
            return NextResponse.json(
                { success: false, error: "This message was just sent to the customer. Check the order" },
                { status: 409 }
            );
        }

        // Send the template via Interakt (the shop's paid custom wording when it has one on)
        let result: SendTemplateResult;
        try {
            result = await sendTemplateMessage(order, templateType, overridePhone, discountPercent, customPrice);
        } catch (sendErr) {
            // It throws only on a read before the send, so nothing went out.
            result = { success: false, error: sendErr instanceof Error ? sendErr.message : "WhatsApp send failed" };
        }
        if (claim && !result.success) await releaseConfirmation(order, claim.at);
        // Interakt may already have the message: then it stays counted.
        if (contact && !result.success && !result.maybeSent) await contact.release();
        const templateName = result.templateName ?? TEMPLATE_NAMES[templateType];

        // Log the outbound message to supabase
        await writeOrReport(
            supabaseAdmin().from("whatsapp_logs").insert({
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
            }),
            `${templateType} log of order ${order.id}`,
        );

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

        // Count the contact, and move an order that still waits to "contacted"
        let movedToContacted = false;
        try {
            const previousStatus = order.status || "new";
            const newContactCount = (order.contact_count || 0) + 1;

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

            movedToContacted = await recordContactOnOrder(supabaseAdmin(), order, {
                contact_count: newContactCount,
                ...(senderName ? followUpStamp({ name: senderName, avatar: senderProfile?.avatar_url }, templateType) : {}),
            });

            // A confirmation sent by hand gets the same automatic follow-ups as the
            // automatic one. The follow-up job re-checks everything when it fires.
            if (templateType === "confirmation") {
                const { data: autoSend, error: autoSendError } = await supabaseAdmin()
                    .from("app_settings")
                    .select("value")
                    .eq("key", AUTO_SEND_SETTINGS_KEY)
                    .eq("tenant_id", order.tenant_id)
                    .maybeSingle();
                if (autoSendError) {
                    console.error(`[Interakt Send API] Settings read failed, no follow-up queued for order ${order.id}:`, autoSendError);
                } else if (parseAutoSendSettings(autoSend?.value).enabled) {
                    await scheduleFollowUpAfterConfirmation(order, autoSend?.value);
                }
            }

            // Log status change in order_status_history (only if status changed)
            if (movedToContacted) {
                await writeOrReport(supabaseAdmin().from("order_status_history").insert({
                    order_id: order.id,
                    from_status: previousStatus,
                    to_status: "contacted",
                    changed_by: "whatsapp_bot",
                    tenant_id: order.tenant_id,
                    notes: `اندز قالب ${templateType === 'confirmation' ? 'التأكيد' : templateType === 'reminder' ? 'التذكير' : 'العرض الخاص'} على واتساب`,
                }), `timeline row of order ${order.id}`);
            }

            console.log(`[Interakt Send API] Order ${order.order_id}: contact_count → ${newContactCount}${movedToContacted ? `, status: ${previousStatus} → contacted` : ''}`);

        } catch (statusErr) {
            console.error("[Interakt Send API] Failed to update order status:", statusErr);
        }

        return NextResponse.json(
            { success: true, messageId: result.messageId, movedToContacted },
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
