"use client";

import { useAutoSendSettings } from "@/hooks/use-auto-send";
import type { FollowUpWindow } from "@/lib/follow-up-window";

export interface ReminderSettings {
    enabled: boolean;
    window: FollowUpWindow;
}

/** The reminder's switch and send hours, for the Settings messages form. */
export function useReminderSettings() {
    const { settings, isLoading, isSaving, patchAsync } = useAutoSendSettings();
    return {
        settings: settings ? { enabled: settings.reminder_enabled, window: settings.reminder_window } : undefined,
        /** Hours after the order the reminder goes (set in the orders panel). */
        delayHours: settings?.reminder_delay_hours,
        isLoading,
        isSaving,
        save: async (next: ReminderSettings): Promise<void> => {
            await patchAsync({ reminder_enabled: next.enabled, reminder_window: next.window });
        },
    };
}
