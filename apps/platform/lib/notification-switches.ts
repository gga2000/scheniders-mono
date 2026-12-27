// apps/platform/lib/notification-switches.ts
//
// The 5 switches a person has for their notifications, each for the computer
// and the phone (push round 2, Ali 7 Dec 2026). They are the bell's kind
// buttons; "delivery" and "other" have no switch of their own and follow
// "changes". Mirrors public.notification_switch() and
// public.notification_device_default()
// (packages/supabase/migrations/20261207104500_push_round2_devices.sql), so the
// dialog shows what the senders do (notification-switches.test.ts).

import type { NotificationKind } from "@/lib/notification-kinds";

export const NOTIFICATION_SWITCHES = ["attention", "new_orders", "changes", "team", "money"] as const;
export type NotificationSwitch = (typeof NOTIFICATION_SWITCHES)[number];

export const NOTIFICATION_DEVICES = ["computer", "phone"] as const;
export type NotificationDevice = (typeof NOTIFICATION_DEVICES)[number];

/** What each switch covers, under its name. new_orders needs none. */
export const SWITCH_HINT_KEYS: Partial<Record<NotificationSwitch, string>> = {
    attention: "notifications.switch.attentionHint",
    changes: "notifications.switch.changesHint",
    team: "notifications.switch.teamHint",
    money: "notifications.switch.moneyHint",
};

export type SwitchPrefs = Record<NotificationSwitch, Record<NotificationDevice, boolean>>;

/** The switch a bell kind answers to. */
export function notificationSwitch(kind: NotificationKind): NotificationSwitch {
    return kind === "attention" || kind === "new_orders" || kind === "team" || kind === "money"
        ? kind
        : "changes";
}

/** Before anyone touches it: money stays off the computer, team stays off the phone. */
export function switchDefault(key: NotificationSwitch, device: NotificationDevice): boolean {
    return !((device === "computer" && key === "money") || (device === "phone" && key === "team"));
}

/** One stored row per switch: `push` is the computer column, `phone` the phone's (null = default). */
export interface SwitchRow {
    category: string;
    push: boolean;
    phone: boolean | null;
}

export function resolveSwitches(rows: readonly SwitchRow[]): SwitchPrefs {
    const byKey = new Map(rows.map((r) => [r.category, r]));
    return Object.fromEntries(NOTIFICATION_SWITCHES.map((key) => {
        const row = byKey.get(key);
        return [key, {
            computer: row ? row.push : switchDefault(key, "computer"),
            phone: row?.phone ?? switchDefault(key, "phone"),
        }];
    })) as SwitchPrefs;
}

/** Quiet hours are minutes from midnight; the pages ask for them with a plain <input type="time">. */
export function minutesToTime(minutes: number): string {
    const h = Math.floor(minutes / 60) % 24;
    const m = minutes % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function timeToMinutes(value: string): number | null {
    const [h, m] = value.split(":").map(Number);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
    return ((h % 24) * 60 + (m % 60) + 1440) % 1440;
}
