"use client";

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@scheniders/ui/dialog";
import { Switch } from "@scheniders/ui/switch";
import { useNotificationSettings } from "@/hooks/use-notification-settings";
import {
    NOTIFICATION_DEVICES,
    NOTIFICATION_SWITCHES,
    type NotificationDevice,
    type NotificationSwitch,
} from "@/lib/notification-switches";
import { useNotificationPush } from "@/hooks/use-notification-push";
import { AndroidAppSettings } from "@/components/android/android-app-settings";
import { useLanguage } from "@/components/providers/language-provider";
import { cn } from "@/lib/utils";
import { Monitor, Smartphone, Moon, AlertTriangle } from "lucide-react";

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

const DEVICE_ICON: Record<NotificationDevice, typeof Monitor> = { computer: Monitor, phone: Smartphone };

/** What each switch covers, under its name. new_orders needs none. */
const HINTS: Partial<Record<NotificationSwitch, string>> = {
    attention: "notifications.switch.attentionHint",
    changes: "notifications.switch.changesHint",
    team: "notifications.switch.teamHint",
    money: "notifications.switch.moneyHint",
};

/** "13:45" <-> minutes from midnight, so the inputs stay plain <input type="time">. */
function toTime(minutes: number): string {
    const h = Math.floor(minutes / 60) % 24;
    const m = minutes % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
function fromTime(value: string): number | null {
    const [h, m] = value.split(":").map(Number);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
    return ((h % 24) * 60 + (m % 60) + 1440) % 1440;
}

export function NotificationSettingsDialog({ open, onOpenChange }: Props) {
    const { t } = useLanguage();
    const { prefs, quietHours, ready, busy, setSwitch, setQuietHours } = useNotificationSettings();
    const push = useNotificationPush();

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>{t("notifications.settingsTitle", "Notification settings")}</DialogTitle>
                    <DialogDescription>
                        {t("notifications.settingsDesc",
                            "Choose what reaches you, where, and when.")}
                    </DialogDescription>
                </DialogHeader>

                {/* Push can't be delivered at all in some browsers; say so rather
                    than letting someone switch on a column that does nothing. */}
                {(push.availability === "unsupported" || push.availability === "blocked") && (
                    <div className="flex items-start gap-2 rounded-lg border border-amber-300/60 bg-amber-50 dark:bg-amber-950/20 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                            {push.availability === "blocked"
                                ? t("notifications.pushBlocked",
                                    "Notifications are blocked in your browser settings")
                                : t("notifications.pushUnsupported",
                                    "This browser can't deliver push notifications")}
                        </span>
                    </div>
                )}

                {/* The Android app: this phone's ringing switch, or a QR to get it. */}
                <AndroidAppSettings />

                {/* 5 kinds × computer / phone: the bell's kind buttons. */}
                <section className="mt-2">
                    <div className="grid grid-cols-[1fr_repeat(2,4.5rem)] items-center gap-y-1">
                        <span />
                        {NOTIFICATION_DEVICES.map((device) => {
                            const Icon = DEVICE_ICON[device];
                            return (
                                <span key={device} className="flex flex-col items-center gap-0.5 text-muted-foreground">
                                    <Icon className="w-4 h-4" />
                                    <span className="text-[11px] font-medium">{t(`notifications.device.${device}`)}</span>
                                </span>
                            );
                        })}

                        {NOTIFICATION_SWITCHES.map((key) => (
                            <div key={key} className="contents">
                                <span className="py-2.5 border-t border-[var(--card-border)]">
                                    <span className="block text-sm font-medium text-foreground">
                                        {t(`notifications.kind.${key}`)}
                                    </span>
                                    {HINTS[key] && (
                                        <span className="block text-xs text-muted-foreground">{t(HINTS[key])}</span>
                                    )}
                                </span>
                                {NOTIFICATION_DEVICES.map((device) => (
                                    <span
                                        key={device}
                                        className="flex justify-center py-2.5 border-t border-[var(--card-border)]"
                                    >
                                        <Switch
                                            id={`pref-${key}-${device}`}
                                            aria-label={`${t(`notifications.kind.${key}`)} · ${t(`notifications.device.${device}`)}`}
                                            checked={prefs[key][device]}
                                            disabled={!ready || busy}
                                            onCheckedChange={(v) => setSwitch(key, device, v)}
                                        />
                                    </span>
                                ))}
                            </div>
                        ))}
                    </div>
                </section>

                {/* Quiet hours */}
                <section className="mt-5 rounded-lg border border-[var(--card-border)] p-3">
                    <div className="flex items-center justify-between gap-3">
                        <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                            <Moon className="w-4 h-4 text-muted-foreground" />
                            {t("notifications.quietHours", "Quiet hours")}
                        </span>
                        <Switch
                            id="quiet-hours-enabled"
                            checked={quietHours.enabled}
                            disabled={!ready || busy}
                            onCheckedChange={(v) => setQuietHours({ enabled: v })}
                        />
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                        {t("notifications.quietHoursDesc")}
                    </p>
                    <div className={cn(
                        "mt-3 flex items-center gap-2",
                        !quietHours.enabled && "opacity-50 pointer-events-none",
                    )}>
                        <label htmlFor="quiet-start" className="text-xs text-muted-foreground">
                            {t("notifications.from", "From")}
                        </label>
                        <input
                            id="quiet-start"
                            type="time"
                            value={toTime(quietHours.start)}
                            disabled={!ready || busy}
                            onChange={(e) => {
                                const v = fromTime(e.target.value);
                                if (v !== null) setQuietHours({ start: v });
                            }}
                            className="rounded-md border border-[var(--card-border)] bg-[var(--card-bg)] px-2 py-1 text-sm"
                        />
                        <label htmlFor="quiet-end" className="text-xs text-muted-foreground">
                            {t("notifications.to", "to")}
                        </label>
                        <input
                            id="quiet-end"
                            type="time"
                            value={toTime(quietHours.end)}
                            disabled={!ready || busy}
                            onChange={(e) => {
                                const v = fromTime(e.target.value);
                                if (v !== null) setQuietHours({ end: v });
                            }}
                            className="rounded-md border border-[var(--card-border)] bg-[var(--card-bg)] px-2 py-1 text-sm"
                        />
                    </div>
                </section>

            </DialogContent>
        </Dialog>
    );
}
