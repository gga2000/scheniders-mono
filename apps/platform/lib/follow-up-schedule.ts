import { scheduleFollowUp } from "@/lib/qstash";
import { nextSendTime, type FollowUpWindow } from "@/lib/follow-up-window";
import { firstFollowUpAfterConfirmation, parseAutoSendSettings } from "@/lib/auto-send-settings";

/** Base URL QStash calls back, or "" when the deployment has none configured. */
export function followUpBaseUrl(): string {
    return process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "");
}

/**
 * Schedule a follow-up for the first moment at or after `earliest` that is
 * inside the store's daytime window. Returns false when nothing was scheduled.
 */
export async function scheduleFollowUpInWindow(params: {
    orderUuid: string;
    templateType: "reminder" | "discount";
    earliest: Date;
    window: FollowUpWindow;
    now?: Date;
}): Promise<boolean> {
    const baseUrl = followUpBaseUrl();
    if (!baseUrl) return false;
    const now = params.now ?? new Date();
    const sendAt = nextSendTime(params.earliest, params.window, params.orderUuid);
    const delaySec = Math.max(0, Math.ceil((sendAt.getTime() - now.getTime()) / 1000));
    return scheduleFollowUp(params.orderUuid, params.templateType, delaySec, baseUrl);
}

/**
 * A confirmation went out for this order: queue what follows it, held to the
 * store's window. That is the reminder at the shop's hours after the order, or
 * the discount when the shop switched the reminder off
 * (firstFollowUpAfterConfirmation). Does nothing when both are off. Never
 * throws, because the confirmation it follows has already been sent.
 */
export async function scheduleFollowUpAfterConfirmation(
    order: { id: string; created_at: string },
    settingsValue: unknown,
): Promise<void> {
    const settings = parseAutoSendSettings(settingsValue);
    const next = firstFollowUpAfterConfirmation(settings, new Date(order.created_at));
    if (!next) return;
    try {
        await scheduleFollowUpInWindow({
            orderUuid: order.id,
            templateType: next.templateType,
            earliest: next.earliest,
            window: settings.reminder_window,
        });
    } catch (error) {
        console.error(`[Follow-up] Failed to schedule ${next.templateType}:`, error);
    }
}
