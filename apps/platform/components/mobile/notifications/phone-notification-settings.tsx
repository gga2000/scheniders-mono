"use client";

import { BellRing, Monitor, Moon, Smartphone, TriangleAlert, type LucideIcon } from "lucide-react";
import { Switch } from "@scheniders/ui/switch";
import { QuietLink } from "@/components/layout/quiet-link";
import { PhoneSheet } from "@/components/mobile/shell/phone-sheet";
import { useAppRinging } from "@/hooks/use-app-ringing";
import { useLanguage } from "@/hooks/use-language";
import { useNotificationPush } from "@/hooks/use-notification-push";
import { useNotificationSettings } from "@/hooks/use-notification-settings";
import { ANDROID_INSTALL_PATH } from "@/lib/android-app";
import { linkedAppDeviceId } from "@/lib/android-app-client";
import { minutesToTime, NOTIFICATION_SWITCHES, SWITCH_HINT_KEYS, timeToMinutes, type NotificationDevice } from "@/lib/notification-switches";
import { cn } from "@/lib/utils";

const CARD = "rounded-[26px] bg-(--card-bg)";
const NAME = "block text-[16px] font-bold leading-snug text-foreground";
const HINT = "block text-[14px] leading-snug text-(--foreground-muted)";
const BUTTON = "inline-flex h-11 items-center gap-2 rounded-full bg-foreground/[0.06] px-5 text-[15px] font-bold text-foreground active:scale-[0.97] disabled:opacity-50";

/** The phone's own column comes first: it is the one in the hand. */
const DEVICES: { device: NotificationDevice; icon: LucideIcon }[] = [
    { device: "phone", icon: Smartphone },
    { device: "computer", icon: Monitor },
];

interface PhoneNotificationSettingsProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

/** The bell's settings on a phone: this phone's ring, what reaches the phone and the computer, and when to be quiet. */
export function PhoneNotificationSettings({ open, onOpenChange }: PhoneNotificationSettingsProps) {
    const { t } = useLanguage();
    return (
        <PhoneSheet open={open} onClose={() => onOpenChange(false)} title={t("notifications.settingsTitle")} className="bg-(--background)" bodyClassName="space-y-3" data-testid="phone-notification-settings">
            <ThisPhone />
            <Switches />
        </PhoneSheet>
    );
}

/** Whether this phone can ring at all: the Fermi app's own switch, the way to get the app, or why the browser stays silent. */
function ThisPhone() {
    const { t } = useLanguage();
    const push = useNotificationPush();
    const appDevice = linkedAppDeviceId();
    if (appDevice) return <AppRinging deviceId={appDevice} />;
    return (
        <>
            {(push.availability === "blocked" || push.availability === "unsupported") && (
                <div className={cn(CARD, "flex items-center gap-3 p-3")}>
                    <Tile icon={TriangleAlert} className="bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200" />
                    <span className="min-w-0 flex-1 text-[15px] font-medium leading-snug text-foreground">{t(push.availability === "blocked" ? "notifications.pushBlocked" : "notifications.pushUnsupported")}</span>
                </div>
            )}
            {/android/i.test(navigator.userAgent) && (
                <div className={cn(CARD, "flex items-start gap-3 p-3")}>
                    <Tile icon={Smartphone} />
                    <span className="min-w-0 flex-1">
                        <span className={NAME}>{t("androidApp.card.title")}</span>
                        <span className={cn(HINT, "mt-0.5")}>{t("androidApp.card.body")}</span>
                        <QuietLink href={ANDROID_INSTALL_PATH} className={cn(BUTTON, "mt-2.5")}>{t("androidApp.card.openLink")}</QuietLink>
                    </span>
                </div>
            )}
        </>
    );
}

function AppRinging({ deviceId }: { deviceId: string }) {
    const { t } = useLanguage();
    const { on, busy, testing, flip, testRing } = useAppRinging(deviceId);
    // Not linked to this person (signed in elsewhere since): nothing to switch.
    if (on === null) return null;
    return (
        <div className={cn(CARD, "p-3")}>
            <div className="flex items-center gap-3">
                <Tile icon={Smartphone} />
                <span className="min-w-0 flex-1">
                    <span className={NAME}>{t("androidApp.ring.title")}</span>
                    <span className={cn(HINT, "mt-0.5")}>{t("androidApp.ring.desc")}</span>
                </span>
                <BigSwitch label={t("androidApp.ring.title")} on={on} disabled={busy} onFlip={(next) => void flip(next)} />
            </div>
            <button type="button" onClick={() => void testRing()} disabled={testing || !on} className={cn(BUTTON, "ms-14 mt-2.5")}>
                <BellRing className="h-4 w-4" aria-hidden="true" />
                {t("androidApp.ring.test")}
            </button>
        </div>
    );
}

function Switches() {
    const { t } = useLanguage();
    const { prefs, quietHours, ready, busy, setSwitch, setQuietHours } = useNotificationSettings();
    const locked = !ready || busy;
    return (
        <>
            <section className={cn(CARD, "px-3.5 pb-1.5")}>
                <div className="flex items-end pt-3">
                    <h3 className="min-w-0 flex-1 pb-1 text-[14px] leading-snug text-(--foreground-muted)">{t("notifications.settingsDesc")}</h3>
                    {DEVICES.map(({ device, icon: Icon }) => (
                        <span key={device} className="flex w-16 shrink-0 flex-col items-center gap-1 pb-1 text-[13px] font-bold text-foreground">
                            <Icon className="h-5 w-5" aria-hidden="true" />
                            {t(`notifications.device.${device}`)}
                        </span>
                    ))}
                </div>
                <ul>
                    {NOTIFICATION_SWITCHES.map((key) => {
                        const name = t(`notifications.kind.${key}`);
                        const hint = SWITCH_HINT_KEYS[key];
                        return (
                            <li key={key} className="flex min-h-[64px] items-center border-t border-(--card-border)/60">
                                <span className="min-w-0 flex-1 py-2">
                                    <span className={NAME}>{name}</span>
                                    {hint && <span className={HINT}>{t(hint)}</span>}
                                </span>
                                {DEVICES.map(({ device }) => (
                                    <BigSwitch key={device} label={`${name} · ${t(`notifications.device.${device}`)}`} on={prefs[key][device]} disabled={locked} onFlip={(next) => setSwitch(key, device, next)} />
                                ))}
                            </li>
                        );
                    })}
                </ul>
            </section>
            <section className={cn(CARD, "p-3")}>
                <div className="flex items-center gap-3">
                    <Tile icon={Moon} />
                    <span className="min-w-0 flex-1">
                        <span className={NAME}>{t("notifications.quietHours")}</span>
                        <span className={cn(HINT, "mt-0.5")}>{t("notifications.quietHoursDesc")}</span>
                    </span>
                    <BigSwitch label={t("notifications.quietHours")} on={quietHours.enabled} disabled={locked} onFlip={(enabled) => setQuietHours({ enabled })} />
                </div>
                {quietHours.enabled && (
                    <div className="mt-3 grid grid-cols-2 gap-2">
                        <Hour label={t("notifications.from")} minutes={quietHours.start} disabled={locked} onPick={(start) => setQuietHours({ start })} />
                        <Hour label={t("notifications.to")} minutes={quietHours.end} disabled={locked} onPick={(end) => setQuietHours({ end })} />
                    </div>
                )}
            </section>
        </>
    );
}

function Hour({ label, minutes, disabled, onPick }: { label: string; minutes: number; disabled: boolean; onPick: (minutes: number) => void }) {
    return (
        <label className="block rounded-[18px] bg-foreground/[0.06] px-4 py-2 text-center text-[13.5px] text-(--foreground-muted)">
            {label}
            <input
                type="time"
                value={minutesToTime(minutes)}
                disabled={disabled}
                onChange={(e) => {
                    const picked = timeToMinutes(e.target.value);
                    if (picked !== null) onPick(picked);
                }}
                className="block h-8 w-full appearance-none bg-transparent text-center text-[17px] font-bold tabular-nums text-foreground outline-none [&::-webkit-calendar-picker-indicator]:hidden"
            />
        </label>
    );
}

/** A switch the size of a thumb: the space around it flips it too. The shared one only slides left to right. */
function BigSwitch({ label, on, disabled, onFlip }: { label: string; on: boolean; disabled: boolean; onFlip: (on: boolean) => void }) {
    return (
        <label dir="ltr" className="grid h-14 w-16 shrink-0 place-items-center">
            <Switch aria-label={label} checked={on} disabled={disabled} onCheckedChange={onFlip} className="scale-[1.18]" />
        </label>
    );
}

function Tile({ icon: Icon, className }: { icon: LucideIcon; className?: string }) {
    return (
        <span aria-hidden="true" className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-foreground/[0.06] text-foreground", className)}>
            <Icon className="h-[22px] w-[22px]" />
        </span>
    );
}
