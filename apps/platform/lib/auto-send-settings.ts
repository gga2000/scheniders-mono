// =============================================
// AUTOMATIC WHATSAPP SETTINGS
//
// One shape for app_settings.whatsapp_auto_send, read the same way by the
// settings route, the dispatcher, the follow-up cron, the order card and the
// orders-page panel. Every field has a default, so a shop that never opened
// the panel behaves exactly as before it existed (Ali, 7 Dec: the panel adds
// per-message switches and times). Pure and client-safe.
// =============================================

import { z } from "zod";
import {
    DEFAULT_FOLLOW_UP_WINDOW,
    DISCOUNT_DELAY_HOURS,
    REMINDER_DELAY_HOURS,
    followUpWindowSchema,
} from "@/lib/follow-up-window";

/** app_settings key. */
export const AUTO_SEND_SETTINGS_KEY = "whatsapp_auto_send";

/** Hours after the order the reminder may go (the panel's menu). */
export const REMINDER_DELAY_CHOICES = [2, 4, 6, 8, 12] as const;
/** Hours after the reminder the discount may go. */
export const DISCOUNT_DELAY_CHOICES = [2, 4, 6, 8] as const;
/** Discount percentages a shop may offer automatically. */
export const DISCOUNT_PERCENT_CHOICES = [5, 10, 15, 20] as const;

export const DEFAULT_DISCOUNT_PERCENT = 10;

const oneOf = (choices: readonly number[]) =>
    z.number().int().refine((n) => choices.includes(n), { message: `must be one of ${choices.join(", ")}` });

export interface AutoSendSettings {
    /** The main switch: nothing automatic goes out while it is off. */
    enabled: boolean;
    /** The confirmation sent the moment a store order arrives. */
    confirmation_enabled: boolean;
    reminder_enabled: boolean;
    /** Hours after the order. */
    reminder_delay_hours: number;
    discount_enabled: boolean;
    /** Hours after the reminder (after the order plus the reminder's hours when the reminder is off). */
    discount_delay_hours: number;
    default_discount_percent: number;
    /** Daytime hours (Baghdad) the reminder and the discount may go out in. */
    reminder_window: z.infer<typeof followUpWindowSchema>;
}

export const DEFAULT_AUTO_SEND_SETTINGS: AutoSendSettings = {
    enabled: false,
    confirmation_enabled: true,
    reminder_enabled: true,
    reminder_delay_hours: REMINDER_DELAY_HOURS,
    discount_enabled: true,
    discount_delay_hours: DISCOUNT_DELAY_HOURS - REMINDER_DELAY_HOURS,
    default_discount_percent: DEFAULT_DISCOUNT_PERCENT,
    reminder_window: DEFAULT_FOLLOW_UP_WINDOW,
};

const D = DEFAULT_AUTO_SEND_SETTINGS;

/**
 * Reads a stored value field by field: a field that is missing or not one of
 * the allowed values falls back to its default without dropping the others.
 * Stored rows from before the panel hold only enabled, reminder_enabled,
 * reminder_window and default_discount_percent.
 */
const storedSchema = z.object({
    enabled: z.boolean().catch(D.enabled),
    confirmation_enabled: z.boolean().catch(D.confirmation_enabled),
    reminder_enabled: z.boolean().catch(D.reminder_enabled),
    reminder_delay_hours: oneOf(REMINDER_DELAY_CHOICES).catch(D.reminder_delay_hours),
    discount_enabled: z.boolean().catch(D.discount_enabled),
    discount_delay_hours: oneOf(DISCOUNT_DELAY_CHOICES).catch(D.discount_delay_hours),
    default_discount_percent: oneOf(DISCOUNT_PERCENT_CHOICES).catch(D.default_discount_percent),
    reminder_window: followUpWindowSchema.catch(D.reminder_window),
});

/** The settings a stored value means; anything unreadable is the default. */
export function parseAutoSendSettings(raw: unknown): AutoSendSettings {
    const value = raw !== null && typeof raw === "object" ? raw : {};
    return storedSchema.parse(value);
}

/**
 * A change sent by the panel, the Settings reminder form or the setup guide.
 * Strict: a field the server does not know is refused rather than stored.
 */
export const autoSendPatchSchema = z
    .object({
        enabled: z.boolean(),
        confirmation_enabled: z.boolean(),
        reminder_enabled: z.boolean(),
        reminder_delay_hours: oneOf(REMINDER_DELAY_CHOICES),
        discount_enabled: z.boolean(),
        discount_delay_hours: oneOf(DISCOUNT_DELAY_CHOICES),
        default_discount_percent: oneOf(DISCOUNT_PERCENT_CHOICES),
        reminder_window: followUpWindowSchema,
    })
    .partial()
    .strict();

export type AutoSendPatch = z.infer<typeof autoSendPatchSchema>;

/**
 * The value to store: what was there, with only the patched fields changed.
 * Keys this file does not know are kept, so an older or newer writer's data
 * survives a save from here.
 */
export function applyAutoSendPatch(stored: unknown, patch: AutoSendPatch): AutoSendSettings & Record<string, unknown> {
    const previous = stored !== null && typeof stored === "object" ? (stored as Record<string, unknown>) : {};
    return { ...previous, ...parseAutoSendSettings(previous), ...patch };
}

const HOUR_MS = 3_600_000;

/** What follows a confirmation: the first follow-up to queue, and from when. */
export interface FirstFollowUp {
    templateType: "reminder" | "discount";
    earliest: Date;
}

/**
 * After a confirmation went out: the reminder at its hours after that
 * confirmation, or, when the shop switched the reminder off, the discount at
 * the time it would have followed the reminder. Null when neither is on.
 *
 * The clock starts at the confirmation, not at the order. The automatic
 * confirmation goes out right after the order, so for most orders the two are
 * the same moment; a confirmation sent by hand hours later (say after a failed
 * send) must still give the customer the shop's hours to answer, instead of
 * a reminder seconds behind it (SCHENIDERS-2X, order 4261208033).
 */
export function firstFollowUpAfterConfirmation(settings: AutoSendSettings, confirmationSentAt: Date): FirstFollowUp | null {
    const sent = confirmationSentAt.getTime();
    if (settings.reminder_enabled) {
        return { templateType: "reminder", earliest: new Date(sent + settings.reminder_delay_hours * HOUR_MS) };
    }
    if (settings.discount_enabled) {
        return {
            templateType: "discount",
            earliest: new Date(sent + (settings.reminder_delay_hours + settings.discount_delay_hours) * HOUR_MS),
        };
    }
    return null;
}
