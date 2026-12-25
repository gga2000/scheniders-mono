import { scopeAllows, type InteraktScope } from "@/lib/interakt-scope";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { WHATSAPP_UNSENT_STATUSES } from "@/lib/orders/whatsapp-unsent";
import { flagOrderForWhatsAppFailure } from "@/lib/whatsapp-error-handler";
import { writeOrReport } from "@/lib/write-or-report";
import { whatsappPurposeOf } from "@scheniders/shared/whatsapp-templates";

/**
 * Recording Interakt delivery receipts against the message they belong to.
 *
 * OBS-3. "WhatsApp delivery rate" was filed as unanswerable because the
 * integration did not record outcomes. Checked against live data, the real
 * shape was worse and more specific:
 *
 *   1. The send path read the provider's message id as `data.message_id`, a
 *      shape Interakt does not send — it returns `id` at the top level. So
 *      `interakt_message_id` was NULL on all 8,862 rows of `whatsapp_logs`,
 *      and no send could ever be matched to its receipt.
 *   2. The receipt handler on the per-tenant endpoint answered
 *      `{"message":"Status ... logged"}` and wrote nothing at all. Receipts
 *      stop dead at 2026-06-01 in the data — 170 messages sent since, with
 *      zero delivered/read/failed of any kind — which is when traffic moved to
 *      that endpoint.
 *   3. The receipt handler on the shared endpoint did write a row, but stamped
 *      every one with `template_name: "cod_order_confirm"` regardless of which
 *      template it was actually about, and recorded no message id, so its rows
 *      could only ever be counted, never joined.
 *
 * Both endpoints now call this. The receipt carries the same id the send
 * returned (`data.message.id`), so the original row supplies the tenant, the
 * order and the real template name.
 */

/** Interakt webhook type → the status we store. */
export const INTERAKT_DELIVERY_STATUSES: Record<string, string> = {
    message_api_sent: "sent",
    message_api_delivered: "delivered",
    message_api_read: "read",
    message_api_failed: "failed",
};

type ReceiptPayload = {
    data?: {
        message?: {
            id?: unknown;
            channel_failure_reason?: unknown;
            meta_data?: { source_data?: { callback_data?: unknown } };
            context?: { callback_data?: unknown };
        };
        customer?: { phone_number?: unknown };
        callbackData?: unknown;
    };
    callbackData?: unknown;
    endCustomerPhone?: unknown;
};

const ORDER_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const asString = (value: unknown): string | null =>
    typeof value === "string" && value.length > 0 ? value : null;

export function extractReceiptMessageId(payload: ReceiptPayload): string | null {
    return asString(payload?.data?.message?.id);
}

/** The messages that ask the customer for a yes (never a staff alert or a delivery update). */
function isAskingMessage(templateName: string | null): boolean {
    return ["confirmation", "reminder", "discount"].includes(whatsappPurposeOf(templateName));
}

/**
 * Interakt took the message and WhatsApp did not deliver it. While the order
 * still waits for the customer, mark it like a send that was refused, so it
 * shows under «واتساب ما انرسل» instead of waiting for an answer that cannot
 * come. A newer message to the customer decides on its own receipt.
 */
async function flagUndelivered(
    db: ReturnType<typeof createSupabaseServiceClient>,
    failed: { messageId: string; tenantId: string; orderUuid: string; reason: string; phone: string },
): Promise<void> {
    const [order, sends] = await Promise.all([
        db.from("orders").select("order_id, status").eq("id", failed.orderUuid).eq("tenant_id", failed.tenantId).maybeSingle(),
        db
            .from("whatsapp_logs")
            .select("interakt_message_id, template_name")
            .eq("tenant_id", failed.tenantId)
            .eq("order_uuid", failed.orderUuid)
            .eq("direction", "outbound")
            .eq("status", "sent")
            .order("created_at", { ascending: false })
            .limit(20),
    ]);
    if (order.error || sends.error) {
        console.error(`[Interakt Webhook] Undelivered message ${failed.messageId} not marked on its order: ${(order.error ?? sends.error)?.message}`);
        return;
    }
    if (!order.data || !(WHATSAPP_UNSENT_STATUSES as readonly string[]).includes(order.data.status)) return;
    const newest = sends.data.find((row) => isAskingMessage(row.template_name));
    if (newest?.interakt_message_id !== failed.messageId) return;
    await flagOrderForWhatsAppFailure(failed.orderUuid, { success: false, error: failed.reason }, order.data.order_id, failed.phone);
}

/**
 * Write one delivery receipt, correlated to the send it belongs to.
 *
 * `scope` is whose messages the endpoint may speak for (lib/interakt-scope). The
 * tenant is the one recorded on the original send, because that is the shop the
 * message was sent for and the one charged for it; without the send, the shop
 * of the order named in the callback; only then the endpoint's own. A shop's
 * private address never reaches another shop's messages.
 *
 * Never throws. A receipt that cannot be stored must not make the webhook fail,
 * or Interakt will retry a message we have already acted on.
 */
export async function recordWhatsAppDeliveryReceipt(
    payload: ReceiptPayload,
    status: string,
    scope: InteraktScope,
): Promise<void> {
    try {
        const supabaseAdmin = createSupabaseServiceClient();
        const messageId = extractReceiptMessageId(payload);

        // The send row, if we can find it. This is the whole point of the id.
        let origin: {
            tenant_id: string | null;
            order_id: string | null;
            order_uuid: string | null;
            template_name: string | null;
        } | null = null;

        if (messageId) {
            let sends = supabaseAdmin
                .from("whatsapp_logs")
                .select("tenant_id, order_id, order_uuid, template_name")
                .eq("interakt_message_id", messageId)
                .eq("direction", "outbound");
            if (scope.kind === "shop") sends = sends.eq("tenant_id", scope.tenantId);
            const { data, error } = await sends
                .order("created_at", { ascending: false })
                .limit(1)
                .maybeSingle();
            if (error) console.error(`[Interakt Webhook] Send of message ${messageId} not read, its receipt is saved unlinked: ${error.message}`);
            origin = data;
        }

        const callbackData =
            asString(payload?.data?.message?.context?.callback_data) ??
            asString(payload?.data?.message?.meta_data?.source_data?.callback_data) ??
            asString(payload?.data?.callbackData) ??
            asString(payload?.callbackData);

        // The receipt can arrive before the send is logged: the order it names
        // still says which shop it belongs to.
        let named: { id: string; order_id: string; tenant_id: string | null } | null = null;
        const orderUuid = callbackData?.replace(/^staff_alert:/, "") ?? "";
        if (!origin && ORDER_UUID.test(orderUuid)) {
            const { data } = await supabaseAdmin.from("orders").select("id, order_id, tenant_id").eq("id", orderUuid).maybeSingle();
            if (data && scopeAllows(scope, data.tenant_id)) named = data;
        }

        const phone =
            asString(payload?.data?.customer?.phone_number) ??
            asString(payload?.endCustomerPhone) ??
            "unknown";

        await writeOrReport(supabaseAdmin.from("whatsapp_logs").insert({
            // Prefer what the send recorded; fall back to the callback, which is
            // what the old handler used on its own and is often prefixed
            // ("staff_alert:<uuid>") rather than an order number.
            order_id: origin?.order_id ?? named?.order_id ?? callbackData ?? "unknown",
            order_uuid: origin?.order_uuid ?? named?.id ?? null,
            tenant_id: origin?.tenant_id ?? named?.tenant_id ?? (scope.kind === "shop" ? scope.tenantId : scope.homeTenantId),
            phone,
            // Was hardcoded to "cod_order_confirm" on every receipt, including
            // receipts for staff alerts.
            // The column is required: a receipt whose send was not logged is kept, not dropped.
            template_name: origin?.template_name ?? "unknown",
            direction: "status_update",
            status,
            interakt_message_id: messageId,
            payload: payload as unknown as Record<string, unknown>,
        }), `"${status}" receipt of message ${messageId ?? "unknown"}`);

        if (status === "failed" && messageId && origin?.tenant_id && origin.order_uuid && isAskingMessage(origin.template_name)) {
            await flagUndelivered(supabaseAdmin, {
                messageId,
                tenantId: origin.tenant_id,
                orderUuid: origin.order_uuid,
                reason: asString(payload?.data?.message?.channel_failure_reason) ?? "Message not delivered",
                phone,
            });
        }
    } catch (err) {
        console.warn("[Interakt Webhook] Failed to record delivery receipt:", err);
    }
}
