import { NextResponse } from "next/server";
import { verifyQstashCallback } from "@/lib/qstash-verify";
import { nothingToDiscount, sendTemplateMessage, TEMPLATE_NAMES, type SendTemplateResult, type TemplateType } from "@/lib/interakt";
import { env } from "@/lib/env";
import { scheduleFollowUpInWindow } from "@/lib/follow-up-schedule";
import { isInsideWindow } from "@/lib/follow-up-window";
import { AUTO_SEND_SETTINGS_KEY, firstFollowUpAfterConfirmation, parseAutoSendSettings } from "@/lib/auto-send-settings";
import { flagOrderForWhatsAppFailure } from "@/lib/whatsapp-error-handler";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { automationFollowUpStamp } from "@/lib/follow-up-state";
import { ORDER_READ_COLUMNS } from "@/lib/repositories/order-columns";
import { withFailureReport } from "@/lib/job-monitor";
import { shopHasFeature } from "@/lib/plan-gate";
import { WHATSAPP_UNDELIVERABLE } from "@/lib/orders/whatsapp-unsent";
import { writeOrReport } from "@/lib/write-or-report";

let _supabaseAdmin: ReturnType<typeof createSupabaseServiceClient> | null = null;
const supabaseAdmin = () => (_supabaseAdmin ??= createSupabaseServiceClient());

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * QStash callback: Auto-send follow-up WhatsApp templates.
 *
 * Called by QStash after the shop's delay (lib/auto-send-settings: the
 * reminder some hours after the order, the discount some hours after the
 * reminder). Verifies the order is still in "contacted" status, and that the
 * shop still sends this message, before sending.
 *
 * QStash delivers again after a 500, so 500 is answered only while nothing can
 * have reached the customer: a failed read or queueing, or a send Interakt
 * refused. A send that may have gone out keeps its claim and answers 200.
 */
async function runFollowUp(request: Request) {
    // Verify QStash signature
    const currentSigningKey = env.QSTASH_CURRENT_SIGNING_KEY;
    const nextSigningKey = env.QSTASH_NEXT_SIGNING_KEY;

    if (!currentSigningKey || !nextSigningKey) {
        return NextResponse.json({ error: "QStash signing keys not configured" }, { status: 401 });
    }
    const body = await request.text();
    const signature = request.headers.get("upstash-signature") || "";

    try {
        await verifyQstashCallback({ currentSigningKey, nextSigningKey, signature, body, requestUrl: request.url });
    } catch {
        console.error("[Auto Follow-up] Invalid QStash signature");
        return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }

    const payload = JSON.parse(body);
    const { orderUuid, templateType } = payload as {
        orderUuid: string;
        templateType: TemplateType;
    };

    if (!orderUuid || !templateType) {
        return NextResponse.json({ error: "Missing orderUuid or templateType" }, { status: 400 });
    }

    if (templateType !== "reminder" && templateType !== "discount") {
        return NextResponse.json({ error: "templateType must be reminder or discount" }, { status: 400 });
    }

    console.log(`[Auto Follow-up] Processing ${templateType} for order ${orderUuid}`);

    // Fetch the order first (to get tenant_id for scoped settings)
    const { data: order, error: fetchErr } = await supabaseAdmin()
        .from("orders")
        .select(ORDER_READ_COLUMNS)
        .eq("id", orderUuid)
        .maybeSingle();

    if (fetchErr) {
        console.error(`[Auto Follow-up] Order ${orderUuid} read failed:`, fetchErr);
        return NextResponse.json({ success: false, error: "Order read failed" }, { status: 500 });
    }
    if (!order) {
        console.error("[Auto Follow-up] Order not found:", orderUuid);
        return NextResponse.json({ skipped: true, reason: "order_not_found" });
    }

    if (order.is_test) {
        return NextResponse.json({ skipped: true, reason: "test_order" });
    }

    // Nobody waits for an answer on an order in the trash or the archive.
    if (order.deleted_at || order.is_archived) {
        return NextResponse.json({ skipped: true, reason: "trashed_or_archived" });
    }

    // Automatic follow-ups are a Team tool; a shop that moved to Start stops here.
    const plan = await shopHasFeature(supabaseAdmin(), order.tenant_id, "whatsapp.auto");
    if (!plan.ok) return NextResponse.json({ success: false, error: plan.error }, { status: 500 });
    if (!plan.allowed) return NextResponse.json({ skipped: true, reason: "plan_has_no_auto_whatsapp" });

    // Check the shop's automatic sending (the main switch, then this message's own)
    const { data: settingsRow, error: settingsErr } = await supabaseAdmin()
        .from("app_settings")
        .select("value")
        .eq("key", AUTO_SEND_SETTINGS_KEY)
        .eq("tenant_id", order.tenant_id)
        .maybeSingle();
    if (settingsErr) {
        // Without the shop's settings the defaults would apply: wrong hours,
        // or a message the shop switched off.
        console.error(`[Auto Follow-up] Settings read failed for order ${orderUuid}:`, settingsErr);
        return NextResponse.json({ success: false, error: "Settings read failed" }, { status: 500 });
    }
    const settings = parseAutoSendSettings(settingsRow?.value);

    if (!settings.enabled) {
        console.log("[Auto Follow-up] Auto-send is disabled, skipping");
        return NextResponse.json({ skipped: true, reason: "auto_send_disabled" });
    }

    // Only send follow-ups for orders still in "contacted" status
    if (order.status !== "contacted") {
        console.log(`[Auto Follow-up] Order ${order.order_id} is "${order.status}", not "contacted". Skipping ${templateType}.`);
        return NextResponse.json({ skipped: true, reason: `status_is_${order.status}` });
    }

    // The customer already said yes on their order page: "please confirm" makes
    // no sense to them, and a discount would give money away on a sold order.
    if (order.self_confirmed_at) {
        return NextResponse.json({ skipped: true, reason: "customer_confirmed" });
    }

    // The customer wrote back since the last message: a person answers them, not
    // the next reminder. A failed read must not send either.
    const { data: answers, error: answersErr } = await supabaseAdmin()
        .from("whatsapp_logs")
        .select("id")
        .eq("tenant_id", order.tenant_id)
        .eq("order_uuid", orderUuid)
        .eq("direction", "inbound")
        .gt("created_at", order.last_contacted_at ?? order.created_at)
        .limit(1);
    if (answersErr) {
        console.error(`[Auto Follow-up] Replies read failed for order ${orderUuid}:`, answersErr);
        return NextResponse.json({ success: false, error: "Replies read failed" }, { status: 500 });
    }
    if (answers && answers.length > 0) {
        return NextResponse.json({ skipped: true, reason: "customer_answered" });
    }

    // The last message could not reach the number at all; neither will this one.
    // Staff see it on the card and call; a hand send that goes out clears it.
    if (order.attention_reasons?.includes(WHATSAPP_UNDELIVERABLE)) {
        return NextResponse.json({ skipped: true, reason: "number_gets_no_whatsapp" });
    }

    // Validate contact_count matches expectation
    const contactCount = order.contact_count || 0;
    if (templateType === "reminder" && contactCount >= 2) {
        console.log(`[Auto Follow-up] Reminder already sent for ${order.order_id} (count=${contactCount})`);
        return NextResponse.json({ skipped: true, reason: "already_sent" });
    }
    if (templateType === "discount" && contactCount >= 3) {
        console.log(`[Auto Follow-up] Discount already sent for ${order.order_id} (count=${contactCount})`);
        return NextResponse.json({ skipped: true, reason: "already_sent" });
    }

    // The store can switch the reminder off; a reminder already queued then
    // stays unsent, and the discount takes its place on the discount's own
    // clock (as if the reminder had gone), when the discount is still on.
    // That clock starts at the confirmation: below two contacts, the last
    // WhatsApp contact the app recorded is the confirmation itself.
    const window = settings.reminder_window;
    if (templateType === "reminder" && !settings.reminder_enabled) {
        const confirmationSentAt = new Date(order.last_contacted_at ?? order.created_at);
        const instead = firstFollowUpAfterConfirmation(settings, confirmationSentAt);
        if (instead?.templateType === "discount") {
            const queued = await scheduleFollowUpInWindow({ orderUuid, templateType: "discount", earliest: instead.earliest, window });
            if (!queued) return notQueued("discount");
        }
        return NextResponse.json({ skipped: true, reason: "reminders_disabled" });
    }
    if (templateType === "discount" && !settings.discount_enabled) {
        return NextResponse.json({ skipped: true, reason: "discounts_disabled" });
    }

    // A paid or free order has no price left to take a discount off.
    if (templateType === "discount" && nothingToDiscount(order)) {
        return NextResponse.json({ skipped: true, reason: "nothing_to_discount" });
    }

    // Never message a customer outside the store's daytime window. QStash can
    // fire late or retry, so the window is re-checked here and the send is
    // re-queued for the next opening instead of going out at night.
    if (!isInsideWindow(new Date(), window)) {
        const queued = await scheduleFollowUpInWindow({ orderUuid, templateType, earliest: new Date(), window });
        if (!queued) return notQueued(templateType);
        return NextResponse.json({ skipped: true, reason: "outside_window" });
    }

    // 1. Claim the follow-up by incrementing contact_count atomically
    const newContactCount = contactCount + 1;
    const { data: updatedOrds, error: updateErr } = await supabaseAdmin()
        .from("orders")
        .update({
            contact_count: newContactCount,
            last_contacted_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        })
        .eq("id", orderUuid)
        // Ensure another invocation hasn't already done this
        .eq("contact_count", contactCount)
        // Still waiting and live: staff may have moved, trashed or archived it since the read
        .eq("status", "contacted")
        .is("deleted_at", null)
        .not("is_archived", "is", true)
        .select("id");

    if (updateErr) {
        console.error("[Auto Follow-up] Failed to claim follow-up for order:", updateErr);
        return NextResponse.json({ success: false, error: updateErr }, { status: 500 });
    }

    if (!updatedOrds || updatedOrds.length === 0) {
        console.log(`[Auto Follow-up] Order ${order.order_id} changed since it was read (sent elsewhere, moved on or trashed).`);
        return NextResponse.json({ skipped: true, reason: "already_claimed" });
    }

    // Refused sends are logged too: the sender-health watch reads this table.
    const logSend = async (status: "sent" | "failed", sent: SendTemplateResult) => {
        const { error } = await supabaseAdmin().from("whatsapp_logs").insert({
            order_id: order.order_id,
            order_uuid: order.id,
            phone: order.phone,
            template_name: sent.templateName ?? TEMPLATE_NAMES[templateType],
            direction: "outbound",
            status,
            interakt_message_id: sent.messageId || null,
            // `offer`: what the customer was promised; a tap applies exactly this.
            payload: { source: "auto_follow_up", templateType, offer: sent.offer, error: sent.error, statusCode: sent.statusCode },
            tenant_id: order.tenant_id,
        });
        if (error) console.error(`[Auto Follow-up] ${status} ${templateType} of ${order.order_id} not logged:`, error);
    };

    // 2. Send the template
    let result: SendTemplateResult;
    try {
        result = await sendTemplateMessage(
            order,
            templateType,
            undefined,
            templateType === "discount" ? settings.default_discount_percent : undefined,
        );
    } catch (sendErr) {
        // It throws only on a read before the send (wording, store contact,
        // wallet), so nothing went out: undo the claim and flag, as for a refusal.
        result = { success: false, error: sendErr instanceof Error ? sendErr.message : "WhatsApp send failed" };
    }

    if (!result.success) {
        console.error(`[Auto Follow-up] Failed to send ${templateType} for ${order.order_id}:`, result.error);
        await logSend("failed", result);

        // Interakt may already have the message: the claim stays and QStash
        // gets a 200, or the customer would get the same message again.
        if (result.maybeSent) {
            await flagOrderForWhatsAppFailure(orderUuid, result, order.order_id, order.phone);
            return NextResponse.json({ skipped: true, reason: "send_outcome_unknown" });
        }

        // 3. Undo the claim, unless staff contacted the customer meanwhile, so QStash's retry can send
        await writeOrReport(
            supabaseAdmin()
                .from("orders")
                .update({ contact_count: contactCount, last_contacted_at: order.last_contacted_at ?? null })
                .eq("id", orderUuid)
                .eq("contact_count", newContactCount),
            `follow-up claim release of order ${orderUuid}`,
        );

        // 4. Flag order for manual review
        await flagOrderForWhatsAppFailure(orderUuid, result, order.order_id, order.phone);

        return NextResponse.json({ success: false, error: result.error }, { status: 500 });
    }

    await logSend("sent", result);

    // Attribute the send so the card's follow-up cue shows the bot rather than
    // nagging for a message that already went out. Written only after a
    // successful send: the claim above is rolled back on failure, this is not.
    const { error: attributionErr } = await supabaseAdmin()
        .from("orders")
        .update(automationFollowUpStamp(templateType))
        .eq("id", orderUuid);

    if (attributionErr) {
        // The message is already out; failing the cron now would make QStash
        // retry and send it twice. Record the failure and carry on.
        console.error("[Auto Follow-up] Failed to record follow-up attribution:", attributionErr);
    }

    console.log(`[Auto Follow-up] ${templateType} sent for ${order.order_id} (count: ${contactCount} → ${newContactCount})`);

    // If this was a reminder, schedule the discount the shop's hours later,
    // again held to the window, unless the shop switched the discount off.
    if (templateType === "reminder" && settings.discount_enabled) {
        await scheduleFollowUpInWindow({
            orderUuid,
            templateType: "discount",
            earliest: new Date(Date.now() + settings.discount_delay_hours * 3_600_000),
            window,
        });
    }

    return NextResponse.json({
        success: true,
        templateType,
        orderNumber: order.order_id,
        newContactCount,
    });
}

/** Nothing was sent or claimed yet, so QStash may deliver this callback again. */
function notQueued(templateType: "reminder" | "discount") {
    return NextResponse.json({ success: false, error: `Could not queue the ${templateType}` }, { status: 500 });
}

export const POST = withFailureReport("auto-follow-up", runFollowUp);
