import { createClient } from "@supabase/supabase-js";
import { supabaseServerFetch } from "@scheniders/shared/supabase-fetch";
import { env } from "./env";
import type { SendTemplateResult } from "./interakt";
import { WHATSAPP_NOTE_REST } from "./orders/whatsapp-unsent";
import { writeOrReport } from "./write-or-report";
import {
    SHOP_DAILY_CAP_REACHED,
    SHOP_DEMO_NOT_SENT,
    SHOP_TRIAL_CAP_REACHED,
    SHOP_WALLET_EMPTY,
    SHOP_WHATSAPP_PAUSED,
} from "./whatsapp-wallet";

const supabaseAdmin = createClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    { global: { fetch: supabaseServerFetch() } },
);

export interface WhatsAppFailureMetadata {
    needs_attention: true;
    attention_reasons: string[];
    delivery_note: string;
}

/**
 * Categorize WhatsApp sending failure and generate order flags.
 */
export function categorizeWhatsAppFailure(
    result: SendTemplateResult,
    orderId: string,
    phone: string
): WhatsAppFailureMetadata {
    const statusCode = result.statusCode || 0;
    const errorMsg = result.error || "Unknown error";

    let reason = "whatsapp_send_failed";
    let notePrefix = "ما اندزت رسالة واتساب";
    const msg = errorMsg.toLowerCase();

    // Categorize by Interakt's own reason first: it answers 400 for an empty
    // wallet, a bad template and a bad number alike, so the status code alone
    // cannot tell a customer's number apart from our own account's state.
    if (errorMsg === SHOP_WALLET_EMPTY) {
        // The shop's own wallet in our app, not the platform's Interakt wallet.
        reason = "whatsapp_shop_wallet_empty";
        notePrefix = "ما اندزت رسالة واتساب: رصيد محفظة المتجر ما يكفي، اشحن المحفظة من «الباقة والمحفظة» بالإعدادات";
    } else if (errorMsg === SHOP_TRIAL_CAP_REACHED) {
        // The free trial's messages are used up; paying turns them back on.
        reason = "whatsapp_trial_cap";
        notePrefix = "ما اندزت رسالة واتساب: خلصت رسائل التجربة المجانية، اختار باقة واشحن المحفظة حتى ترجع الرسائل";
    } else if (errorMsg === SHOP_WHATSAPP_PAUSED) {
        // Paused to protect the shared number; the merchant confirms by hand.
        reason = "whatsapp_paused";
        notePrefix = "ما اندزت رسالة واتساب: الرسائل التلقائية واكفة مؤقتاً لهذا المتجر لأن أغلب رسائله الأخيرة ما وصلت، أكّد الطلب يدوياً من واتسابك";
    } else if (errorMsg === SHOP_DAILY_CAP_REACHED) {
        reason = "whatsapp_rate_limited";
        notePrefix = "ما اندزت رسالة واتساب: المتجر وصل حد الرسائل اليومي";
    } else if (msg.includes("sufficient balance") || msg.includes("recharge your wallet")) {
        reason = "whatsapp_wallet_empty";
        notePrefix = "ما اندزت رسالة واتساب: الخدمة واكفة من عدنا، مو من محفظتك. أكّد الطلب يدوياً من واتسابك";
    } else if (/phone ?number|country ?code/.test(msg)) {
        reason = "whatsapp_invalid_number";
        notePrefix = "ما اندزت رسالة واتساب: رقم الزبون مو صحيح";
    } else if (statusCode === 429 || msg.includes("rate limit")) {
        reason = "whatsapp_rate_limited";
        notePrefix = "ما اندزت رسالة واتساب: وصلنا حد الإرسال، جرّب مرة ثانية بعد شوية";
    } else if (
        statusCode >= 500 ||
        msg.includes("network") ||
        msg.includes("invalid response")
    ) {
        reason = "whatsapp_network_error";
        notePrefix = "ما اندزت رسالة واتساب: صار خلل بالاتصال، جرّب مرة ثانية";
    } else if (
        statusCode === 403 ||
        msg.includes("not configured") ||
        msg.includes("template")
    ) {
        reason = "whatsapp_config_error";
        notePrefix = "ما اندزت رسالة واتساب: صار خلل بإعدادات واتساب، راجعنا";
    }

    // Build a clean, human-readable delivery note (no raw error dumps)
    const deliveryNote = `${notePrefix}${WHATSAPP_NOTE_REST}${phone} - طلب: ${orderId} (رمز الخطأ ${statusCode || 'N/A'})`;

    return {
        needs_attention: true,
        attention_reasons: [reason],
        delivery_note: deliveryNote
    };
}

/**
 * Flag order as needing attention due to WhatsApp failure.
 * Merges new attention_reasons with any existing ones (deduped).
 * Also logs the failure to order_status_history for the timeline.
 */
export async function flagOrderForWhatsAppFailure(
    orderUuid: string,
    result: SendTemplateResult,
    orderId: string,
    phone: string
): Promise<void> {
    // The demo store never sends; that is not a failure to flag (Fermi B13).
    if (result.error === SHOP_DEMO_NOT_SENT) return;
    const flags = categorizeWhatsAppFailure(result, orderId, phone);

    // Fetch existing attention_reasons to merge (not overwrite)
    const { data: current, error: readError } = await supabaseAdmin
        .from("orders")
        .select("attention_reasons, tenant_id")
        .eq("id", orderUuid)
        .maybeSingle();
    if (readError || !current) {
        // Flagging anyway would wipe the order's other reasons, and a timeline
        // row without the tenant is invisible to the shop (NEW-P1-17).
        console.error(`[WhatsApp Error Handler] Order ${orderId} not flagged (${flags.attention_reasons[0]}): ${readError?.message ?? "order not found"}`);
        return;
    }

    const existing = (current.attention_reasons as string[] | null) ?? [];
    const merged = [...new Set([...existing, ...flags.attention_reasons])];

    const flagged = await writeOrReport(
        supabaseAdmin
            .from("orders")
            .update({
                needs_attention: true,
                attention_reasons: merged,
                delivery_note: flags.delivery_note,
                updated_at: new Date().toISOString(),
            })
            .eq("id", orderUuid),
        `WhatsApp failure flag of order ${orderId}`,
    );
    if (flagged) {
        console.log(`[WhatsApp Error Handler] Order ${orderId} flagged with: ${flags.attention_reasons[0]} (merged: ${merged.join(', ')})`);
    }

    // Log to order_status_history so it shows in the timeline permanently
    await writeOrReport(
        supabaseAdmin.from("order_status_history").insert({
            order_id: orderUuid,
            from_status: null,
            to_status: null,
            changed_by: "whatsapp_bot",
            notes: flags.delivery_note,
            tenant_id: current.tenant_id,
        }),
        `WhatsApp failure timeline row of order ${orderId}`,
    );
}

/**
 * Clear WhatsApp-specific failure flags from an order after a successful send.
 * Preserves non-WhatsApp attention_reasons (e.g., high_risk_customer, delivery_*).
 */
export async function clearWhatsAppFailureFlags(orderUuid: string): Promise<void> {
    const { data: current, error: readError } = await supabaseAdmin
        .from("orders")
        .select("attention_reasons")
        .eq("id", orderUuid)
        .maybeSingle();
    if (readError || !current) {
        // Clearing anyway would wipe reasons that have nothing to do with WhatsApp.
        console.error(`[WhatsApp Error Handler] Flags of order ${orderUuid} not cleared: ${readError?.message ?? "order not found"}`);
        return;
    }

    const existing = (current.attention_reasons as string[] | null) ?? [];
    const remaining = existing.filter(r => !r.startsWith("whatsapp_"));

    await writeOrReport(
        supabaseAdmin
            .from("orders")
            .update({
                needs_attention: remaining.length > 0,
                attention_reasons: remaining.length > 0 ? remaining : null,
                delivery_note: remaining.length > 0 ? undefined : null,
            })
            .eq("id", orderUuid),
        `cleared WhatsApp flags of order ${orderUuid}`,
    );
}
