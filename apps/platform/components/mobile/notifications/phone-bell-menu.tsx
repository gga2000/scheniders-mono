"use client";

import { BellOff, BellRing, Check, CircleDot, Loader2, Settings2, Trash2 } from "lucide-react";
import { useNotificationWords } from "@/components/layout/notification-words";
import { PhoneActionRow, PhoneActionSheet } from "@/components/mobile/shell/phone-action-sheet";
import type { Bell } from "@/hooks/use-bell";
import { useLanguage } from "@/hooks/use-language";
import type { NotificationPushState } from "@/hooks/use-notification-push";
import { cn } from "@/lib/utils";

interface PhoneBellMenuProps {
    open: boolean;
    onClose: () => void;
    bell: Bell;
    /** This phone's pop-ups; absent where the Fermi app rings by itself. */
    push?: NotificationPushState;
    onSettings: () => void;
}

/** The bell's rarer choices: only unread lines, one person's lines, this phone's pop-ups, settings, a clean start. */
export function PhoneBellMenu({ open, onClose, bell, push, onSettings }: PhoneBellMenuProps) {
    const { t } = useLanguage();
    const { person } = useNotificationWords();
    const people = bell.facets?.actors ?? [];
    const pick = (choose: () => void) => () => {
        choose();
        onClose();
    };
    const blocked = push?.availability === "blocked";

    return (
        <PhoneActionSheet open={open} onClose={onClose} title={t("phone.bell.options")} data-testid="phone-bell-menu">
            <PhoneActionRow
                icon={<CircleDot />}
                label={t("notifications.unreadOnly")}
                selected={bell.unreadOnly}
                trailing={bell.unreadOnly && <Check className="me-2 h-5 w-5" aria-hidden="true" />}
                onClick={pick(() => bell.setUnreadOnly(!bell.unreadOnly))}
            />
            {people.length > 1 && (
                <section aria-labelledby="phone-bell-people" className="px-2.5 pb-3 pt-2">
                    <h3 id="phone-bell-people" className="pb-2 text-[15px] font-bold text-(--foreground-muted)">{t("notifications.drawer.people")}</h3>
                    <div className="flex flex-wrap gap-2">
                        <Person name={t("notifications.drawer.everyone")} on={bell.actor === null} onPick={pick(() => bell.setActor(null))} />
                        {people.map(({ name }) => (
                            <Person key={name} name={person(name)} on={bell.actor === name} onPick={pick(() => bell.setActor(name))} />
                        ))}
                    </div>
                </section>
            )}
            {push && push.ready && (push.availability === "ready" || blocked) && (
                <PhoneActionRow
                    icon={push.busy ? <Loader2 className="animate-spin" /> : push.enabled ? <BellRing /> : <BellOff />}
                    label={t("phone.bell.thisPhone")}
                    hint={t(blocked ? "notifications.pushBlocked" : push.enabled ? "phone.bell.thisPhone.on" : "phone.bell.thisPhone.off")}
                    selected={push.enabled}
                    disabled={push.busy || blocked}
                    trailing={push.enabled && <Check className="me-2 h-5 w-5" aria-hidden="true" />}
                    onClick={push.toggle}
                />
            )}
            <PhoneActionRow icon={<Settings2 />} label={t("notifications.settingsTitle")} hint={t("notifications.settingsDesc")} onClick={pick(onSettings)} />
            {bell.feed.notifications.length > 0 && <PhoneActionRow danger icon={<Trash2 />} label={t("notifications.clearAll")} onClick={pick(bell.feed.clearAll)} />}
        </PhoneActionSheet>
    );
}

function Person({ name, on, onPick }: { name: string; on: boolean; onPick: () => void }) {
    return (
        <button
            type="button"
            onClick={onPick}
            aria-pressed={on}
            className={cn("h-11 max-w-full truncate rounded-full px-4 text-[15px] font-bold active:scale-[0.97]", on ? "bg-foreground text-background" : "bg-foreground/[0.06] text-foreground")}
        >
            <bdi>{name}</bdi>
        </button>
    );
}
