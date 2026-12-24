/**
 * Staff WhatsApp Alerts — types, phone normalization, and order-create fanout.
 *
 * Storage shape (in app_settings keyed by 'staff_alert_numbers', tenant-scoped):
 *   { enabled: boolean, numbers: { phone, name?, added_at? }[] }
 *
 * Fanout is invoked from createOrderAction after a successful insert. It is
 * tenant-scoped: the alert allowlist for the order's tenant is fetched and
 * each registered number is sent the `new_order_alert_staff` Interakt
 * template. Failures are logged but do not affect the order creation result.
 * Every send is logged in whatsapp_logs like a customer message: the shop
 * pays it when it is delivered, and a trial counts it.
 */

import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { shopHasFeature } from "@/lib/plan-gate";
import { sendStaffAlertMessage } from "@/lib/interakt";
import { WHATSAPP_TEMPLATES } from "@scheniders/shared/whatsapp-templates";
import type { Order } from "@/types/order";
import { maskIraqiMobile, normalizeIraqiMobile } from "@scheniders/shared";

export const STAFF_ALERT_SETTINGS_KEY = "staff_alert_numbers";

export interface StaffNumberEntry {
    phone: string;
    name?: string;
    added_at?: string;
}

export interface StaffAlertSettings {
    enabled: boolean;
    numbers: StaffNumberEntry[];
}

/** An Iraqi mobile in any common form as "964XXXXXXXXXX", or null when it is not one. */
export function iraqMobileE164(raw: string | null | undefined): string | null {
    const local = normalizeIraqiMobile(raw);
    return local ? `964${local.slice(1)}` : null;
}

/**
 * Load the staff alert settings (allowlist + toggle) for a specific tenant.
 * Returns a safe default (disabled, empty) if the row is missing or malformed.
 * A failed read throws: "could not tell" must not look like "alerts are off".
 */
export async function getStaffAlertSettings(
    tenantId: string | null,
): Promise<StaffAlertSettings> {
    if (!tenantId) return { enabled: false, numbers: [] };
    const { data, error } = await createSupabaseServiceClient()
        .from("app_settings")
        .select("value")
        .eq("key", STAFF_ALERT_SETTINGS_KEY)
        .eq("tenant_id", tenantId)
        .maybeSingle();
    if (error) throw error;

    const raw = data?.value as Partial<StaffAlertSettings> | undefined;
    const numbers = Array.isArray(raw?.numbers) ? raw.numbers : [];
    return {
        enabled: raw?.enabled === true,
        // Defensive: only keep entries with a valid Iraqi number.
        numbers: numbers.filter((n) => !!n && typeof n.phone === "string" && iraqMobileE164(n.phone) !== null),
    };
}

export interface FanoutResult {
    attempted: number;
    succeeded: number;
    failed: number;
}

/**
 * Fire-and-forget: send the new-order alert template to every registered
 * staff number for the order's tenant. Failures per-recipient are logged
 * but the function never throws to its caller.
 *
 * SAFETY: every recipient phone is re-validated through iraqMobileE164
 * before sending. The allowlist is the source of truth — we do not send
 * to any number absent from the tenant's settings row.
 */
export async function sendNewOrderAlertToStaff(
    order: Order,
    tenantId: string | null,
): Promise<FanoutResult> {
    const result: FanoutResult = { attempted: 0, succeeded: 0, failed: 0 };

    if (!tenantId) return result;

    let settings: StaffAlertSettings;
    try {
        settings = await getStaffAlertSettings(tenantId);
    } catch (err) {
        console.error(`[staff-alerts] order ${order.order_id}: not sent, the shop's numbers could not be read:`, err);
        return result;
    }
    if (!settings.enabled || settings.numbers.length === 0) return result;

    // Staff alerts are a Team tool (bots.staff): a shop on Start keeps its
    // numbers saved, and they ring again once it moves up.
    const plan = await shopHasFeature(createSupabaseServiceClient(), tenantId, "bots.staff");
    if (!plan.ok) {
        console.warn(`[staff-alerts] not sent, the shop's plan could not be read: ${plan.error}`);
        return result;
    }
    if (!plan.allowed) return result;

    const targets = settings.numbers
        .map((n) => iraqMobileE164(n.phone))
        .filter((p): p is string => p !== null);

    if (targets.length === 0) return result;

    result.attempted = targets.length;

    await Promise.all(
        targets.map(async (phone) => {
            try {
                const r = await sendStaffAlertMessage(order, phone);
                const { error: logError } = await createSupabaseServiceClient().from("whatsapp_logs").insert({
                    order_id: order.order_id,
                    tenant_id: tenantId,
                    phone,
                    template_name: WHATSAPP_TEMPLATES.staffAlert.name,
                    direction: "outbound",
                    status: r.success ? "sent" : "failed",
                    interakt_message_id: r.messageId ?? null,
                    recipient_type: "staff",
                    payload: { source: "staff-alert", error: r.error, response: r.raw, statusCode: r.statusCode },
                });
                if (logError) console.warn(`[staff-alerts] could not log the send to ${maskIraqiMobile(phone) ?? "unknown"}:`, logError.message);
                if (r.success) result.succeeded++;
                else {
                    result.failed++;
                    console.warn(`[staff-alerts] send failed to ${maskIraqiMobile(phone) ?? "unknown"}:`, r.error);
                }
            } catch (err) {
                result.failed++;
                console.warn(`[staff-alerts] send threw for ${maskIraqiMobile(phone) ?? "unknown"}:`, err);
            }
        }),
    );

    return result;
}
