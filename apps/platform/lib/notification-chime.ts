// apps/platform/lib/notification-chime.ts
//
// Whether an arriving notification should make a sound.
//
// An open tab sounds for what the person's computer switch lets through (one of
// the 5 switches in the settings, lib/notification-switches.ts), outside quiet
// hours, never for their own action.
//
// The decision is kept here, away from the audio element, so it can be tested
// without a browser.

import type { QuietHours } from "@/hooks/use-notification-settings";
import { notificationKind } from "@/lib/notification-kinds";
import { notificationSwitch, type SwitchPrefs } from "@/lib/notification-switches";

/** Minutes elapsed since local midnight — the unit quiet hours are stored in. */
export const minutesOfDay = (date: Date): number =>
    date.getHours() * 60 + date.getMinutes();

/**
 * Quiet hours are two minute-of-day marks, and the window may wrap midnight
 * (the default, 00:00 → 08:00, does not; 22:00 → 07:00 would). `start === end`
 * is treated as no window rather than as a silent 24 hours: someone who drags
 * both handles together has not asked to be deafened forever.
 */
export function isWithinQuietHours(nowMinutes: number, quiet: QuietHours): boolean {
    if (!quiet.enabled) return false;
    const { start, end } = quiet;
    if (start === end) return false;
    return start < end
        ? nowMinutes >= start && nowMinutes < end
        : nowMinutes >= start || nowMinutes < end;
}

export interface ChimeInput {
    type: string;
    category: string;
    /** The reader did this themselves — their own click shouldn't ping back. */
    isOwnAction: boolean;
    prefs: SwitchPrefs;
    quietHours: QuietHours;
    nowMinutes: number;
}

/**
 * An open tab sounds for what the person's computer switch lets through, the
 * same switch the pop-ups follow (round 2: the separate "Sound" column went).
 */
export function shouldChime(input: ChimeInput): boolean {
    if (input.isOwnAction) return false;
    if (isWithinQuietHours(input.nowMinutes, input.quietHours)) return false;
    return input.prefs[notificationSwitch(notificationKind(input.type, input.category))].computer;
}

export const SOUND_URLS = {
    newOrder: "/sounds/order.mp3",
    orderChange: "/sounds/change.mp3",
    orderCancelled: "/sounds/order-cancelled.mp3",
    orderConfirmed: "/sounds/order-confirm.mp3",
    message: "/sounds/message.mp3",
    other: "/sounds/others.mp3",
} as const;

export interface SoundSubject {
    /** Dotted event name, e.g. "order.created". */
    type: string;
    payload: Record<string, unknown>;
}

/**
 * Which file a notification plays. Moving an order to confirmed sounds the same
 * whether the customer answered on WhatsApp or a teammate did it by hand.
 */
export function soundUrlFor(subject: SoundSubject): string {
    const { type, payload } = subject;
    if (type === "order.created") return SOUND_URLS.newOrder;
    if (type === "order.status_changed" || type === "order.bulk_status_changed") {
        const next = payload.new_status;
        if (next === "cancelled") return SOUND_URLS.orderCancelled;
        if (next === "confirmed") return SOUND_URLS.orderConfirmed;
        return SOUND_URLS.orderChange;
    }
    if (type === "order.updated") return SOUND_URLS.orderChange;
    if (type.startsWith("chat.")) return SOUND_URLS.message;
    return SOUND_URLS.other;
}
