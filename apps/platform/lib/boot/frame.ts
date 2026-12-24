import type { QueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import * as frame from "@/lib/frame-reads";

/**
 * The longest the first answer waits for the frame's reads. The app starts on
 * this answer, so one slow read must not hold the page: what is not in by
 * then is left out, and its hook reads it as it would have anyway.
 */
export const FRAME_WAIT_MS = 600;

/**
 * Starts the reads the app's frame makes on every page (lib/frame-reads.ts)
 * into `queryClient`, under their hooks' keys. Resolves when all are in, or
 * after FRAME_WAIT_MS. A failed read is left out, never thrown.
 *
 * Only small single-table reads and row lookups belong here. The counting
 * ones (the bell, unread chats, trial orders) stay with the browser.
 */
export async function readFrame(queryClient: QueryClient, client: SupabaseClient, userId: string, tenantId: string): Promise<void> {
    const read = <T>(queryKey: readonly unknown[], queryFn: () => Promise<T>) => queryClient.prefetchQuery({ queryKey, queryFn });

    // The switches' key carries the shop's plan, so they follow its row.
    const shopThenSwitches = async () => {
        await read(frame.tenantKey(tenantId), () => frame.readTenant(client, tenantId));
        const tenant = queryClient.getQueryData<frame.TenantRow | null>(frame.tenantKey(tenantId));
        if (tenant) await read(frame.planSwitchesKey(tenantId, tenant), () => frame.readPlanSwitches(client, tenantId));
    };

    const all = Promise.all([
        shopThenSwitches(),
        read(frame.billingLockKey(tenantId), () => frame.readBillingLock(client, tenantId)),
        read(frame.appSettingsKey(tenantId), () => frame.readAppSettings(client, tenantId)),
        read(frame.tenantMembersKey(tenantId), () => frame.readTenantMembers(client, tenantId)),
        read(frame.notificationPrefsKey(userId, tenantId), () => frame.readNotificationPrefs(client, userId, tenantId)),
        read(frame.notificationSettingsKey(userId, tenantId), () => frame.readNotificationSettings(client, userId, tenantId)),
        read(frame.pushPrefKey(userId, tenantId), () => frame.readPushPref(client, userId, tenantId)),
        read(frame.pushSignUpsKey(userId), () => frame.readPushSignUps(client, userId)),
        read(frame.passwordReminderKey(userId), () => frame.readPasswordReminderDue(client)),
        read(frame.guideProgressKey(tenantId, userId), () => frame.readGuideProgress(client, tenantId, userId)),
        read(frame.guideEventsKey(tenantId, userId), () => frame.readGuideEvents(client, tenantId, userId)),
    ]);

    let timer: ReturnType<typeof setTimeout> | undefined;
    const waited = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, FRAME_WAIT_MS);
    });
    await Promise.race([all, waited]);
    clearTimeout(timer);
}
