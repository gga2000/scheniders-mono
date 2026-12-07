"use client";

import { useMemo } from "react";
import { readSetting, useSettings } from "@/hooks/use-settings";
import type { WaAutoSend } from "@/lib/orders/whatsapp-steps";

/** The shop's automatic sending as the server reads it: undefined until the settings are in, null when it is off. */
export function useWaAutoSend(): WaAutoSend | null | undefined {
    const { settings, loaded } = useSettings();
    return useMemo(() => {
        if (!loaded) return undefined;
        const value = readSetting(settings, "whatsapp_auto_send");
        if (!value.enabled) return null;
        return {
            enabled: true,
            reminders: value.reminder_enabled,
            reminderDelayHours: value.reminder_delay_hours,
            discounts: value.discount_enabled,
            discountDelayHours: value.discount_delay_hours,
            window: value.reminder_window,
            discountPercent: value.default_discount_percent,
        };
    }, [settings, loaded]);
}
