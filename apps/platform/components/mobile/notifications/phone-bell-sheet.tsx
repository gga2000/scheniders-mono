"use client";

import { ArrowUp, Bell as BellIcon, CheckCheck, CheckCircle2, CloudAlert, Ellipsis, Loader2 } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { bellTabs } from "@/components/layout/bell-chips";
import { useNotificationWords } from "@/components/layout/notification-words";
import { PhoneEmpty } from "@/components/mobile/shell/phone-empty";
import { PhoneDropPill, PhonePills } from "@/components/mobile/shell/phone-pills";
import { PhoneSheet, SHEET_BUTTON } from "@/components/mobile/shell/phone-sheet";
import { useFinancialVisibility } from "@/components/providers/financial-visibility-provider";
import type { Bell } from "@/hooks/use-bell";
import { useLanguage } from "@/hooks/use-language";
import type { AttentionLine } from "@/hooks/use-notification-center";
import { useNotificationPush, type NotificationPushState } from "@/hooks/use-notification-push";
import { useOpenNotification } from "@/hooks/use-open-notification";
import { linkedAppDeviceId } from "@/lib/android-app-client";
import { buildFeedSections } from "@/lib/notification-feed-sections";
import { PhoneBellMenu } from "./phone-bell-menu";
import { PhoneFeed } from "./phone-feed";
import { PhoneNeeds } from "./phone-needs";
import { PhonePushOffer } from "./phone-push-offer";

/** «يحتاجك» lines over «الكل» before the "+N" button. */
const NEEDS_ON_TOP = 3;
const NO_NEEDS: AttentionLine[] = [];

interface PhoneBellSheetProps {
    bell: Bell;
    onSettings: () => void;
}

/**
 * What the phone's bell opens: one tall sheet with what needs someone now and
 * under it what happened, day by day. Looking far back (search, a range of
 * days) stays on the computer, in its history.
 */
export function PhoneBellSheet({ bell, onSettings }: PhoneBellSheetProps) {
    const { t } = useLanguage();
    const [menuOpen, setMenuOpen] = useState(false);
    const list = useRef<HTMLDivElement>(null);
    const push = useNotificationPush();
    // Inside the Fermi app the phone rings by itself: the browser's pop-ups would ring twice.
    const phonePush = linkedAppDeviceId() === null ? push : undefined;
    const close = () => bell.setOpen(false);
    const toTop = () => list.current?.scrollTo({ top: 0 });
    const { unreadCount } = bell.feed;

    return (
        <>
            <PhoneSheet
                open={bell.open}
                onClose={close}
                title={t("phone.bell.title")}
                beside={unreadCount > 0 && (
                    <span className="grid h-7 min-w-7 place-items-center rounded-full bg-[#d91f36] px-2 text-[14px] font-bold leading-none tabular-nums text-white">{unreadCount > 99 ? "99+" : unreadCount}</span>
                )}
                actions={
                    <button type="button" onClick={() => setMenuOpen(true)} aria-haspopup="dialog" aria-label={t("phone.bell.options")} className={SHEET_BUTTON}>
                        <Ellipsis className="h-5 w-5" aria-hidden="true" />
                    </button>
                }
                pinned={<Picks bell={bell} onPick={toTop} />}
                bodyRef={list}
                className="h-[94dvh] max-h-[94dvh] bg-(--background)"
                data-testid="phone-bell"
            >
                <Lines bell={bell} push={phonePush} onClose={close} toTop={toTop} />
            </PhoneSheet>
            <PhoneBellMenu open={bell.open && menuOpen} onClose={() => setMenuOpen(false)} bell={bell} push={phonePush} onSettings={onSettings} />
        </>
    );
}

/** The kinds, and under them what else the list is narrowed to. */
function Picks({ bell, onPick }: { bell: Bell; onPick: () => void }) {
    const { t } = useLanguage();
    const { canReveal } = useFinancialVisibility();
    const { person } = useNotificationWords();
    const pills = bellTabs({ picked: bell.chip, facets: bell.facets, needs: bell.attention.lines.length, seesMoney: canReveal }).map(({ id, count }) => ({
        id,
        label: t(`notifications.kind.${id}`),
        count,
        calls: id === "attention",
        on: bell.chip === id,
        pick: () => {
            bell.setChip(id);
            onPick();
        },
    }));
    return (
        <>
            <PhonePills pills={pills} className="pt-0" data-testid="phone-bell-kinds" />
            {(bell.unreadOnly || bell.actor !== null) && (
                <div className="flex flex-wrap gap-2 px-4 pb-2">
                    {bell.unreadOnly && <PhoneDropPill label={t("notifications.unreadOnly")} onDrop={() => bell.setUnreadOnly(false)} />}
                    {bell.actor !== null && <PhoneDropPill label={person(bell.actor)} onDrop={() => bell.setActor(null)} />}
                </div>
            )}
        </>
    );
}

interface LinesProps {
    bell: Bell;
    push?: NotificationPushState;
    onClose: () => void;
    toTop: () => void;
}

function Lines({ bell, push, onClose, toTop }: LinesProps) {
    const { t } = useLanguage();
    const { feed, attention, chip, setChip } = bell;
    const { open: openNotification, openingId } = useOpenNotification(feed.markAsRead);
    // What needs someone is the shop's, not one person's doing.
    const needs = (chip === "all" || chip === "attention") && bell.actor === null ? attention.lines : NO_NEEDS;
    // Under «يحتاجك» in full, the list holds only what no longer does.
    const sections = useMemo(() => {
        const above = new Set(chip === "attention" ? needs.map((line) => line.id) : []);
        return buildFeedSections(feed.notifications.filter((n) => !above.has(n.id)));
    }, [chip, needs, feed.notifications]);

    return (
        <>
            {/* Arrivals wait behind this instead of pushing down what someone is reading. */}
            {feed.pendingCount > 0 && (
                <div className="sticky top-2 z-10 flex h-0 justify-center">
                    <button
                        type="button"
                        onClick={() => {
                            feed.refresh();
                            toTop();
                        }}
                        className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-foreground px-5 text-[15px] font-bold text-background shadow-[0_8px_24px_rgba(29,23,21,0.28)] active:scale-[0.97]"
                    >
                        <ArrowUp className="h-4 w-4" aria-hidden="true" />
                        {t("phone.bell.showNew", { count: feed.pendingCount })}
                    </button>
                </div>
            )}
            <PhoneNeeds
                lines={needs}
                brief={chip === "all" ? NEEDS_ON_TOP : undefined}
                onMore={() => {
                    setChip("attention");
                    toTop();
                }}
                onHide={attention.hide}
                onRead={feed.markAsRead}
                onNavigate={onClose}
            />
            <PhonePushOffer push={push} />
            {sections.length > 0 ? (
                <>
                    <PhoneFeed
                        sections={sections}
                        openingId={openingId}
                        onOpen={async (n) => {
                            // Only once it leads somewhere: an order that is gone leaves the reader here.
                            if (await openNotification(n)) onClose();
                        }}
                        onRead={feed.markAsRead}
                        onReadAll={feed.unreadCount > 0 ? feed.markAllAsRead : undefined}
                    />
                    {feed.hasMore && (
                        <button type="button" onClick={feed.loadMore} disabled={feed.isLoadingMore} className="mt-3 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-(--card-bg) text-[16px] font-bold text-foreground active:scale-[0.98]">
                            {feed.isLoadingMore && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                            {t("phone.bell.older")}
                        </button>
                    )}
                </>
            ) : (
                <NoLines bell={bell} needs={needs.length} />
            )}
        </>
    );
}

/** No lines: on their way, not loaded, or nothing to say, each in its own words. */
function NoLines({ bell, needs }: { bell: Bell; needs: number }) {
    const { t } = useLanguage();
    const { feed, chip } = bell;
    if (feed.isLoading) {
        return (
            <div aria-busy="true" data-testid="phone-bell-loading" className="mt-12 overflow-hidden rounded-[26px] bg-(--card-bg)">
                {[0, 1, 2, 3, 4].map((row) => (
                    <div key={row} className="flex animate-pulse items-center gap-3 px-3.5 py-3">
                        <span className="h-14 w-14 shrink-0 rounded-[17px] bg-foreground/[0.07]" />
                        <span className="flex-1 space-y-2.5">
                            <span className="block h-4 w-2/5 rounded-full bg-foreground/[0.07]" />
                            <span className="block h-3.5 w-3/4 rounded-full bg-foreground/[0.07]" />
                        </span>
                    </div>
                ))}
            </div>
        );
    }
    if (feed.failed) return <PhoneEmpty alert name="failed" icon={CloudAlert} title={t("common.loadFailedTitle")} action={{ label: t("orders.ui.tryAgain"), onClick: feed.retry }} />;
    if (bell.unreadOnly) return <PhoneEmpty name="allRead" icon={CheckCheck} title={t("phone.bell.allRead")} />;
    if (chip === "attention") return needs > 0 ? null : <PhoneEmpty name="allClear" icon={CheckCircle2} title={t("notifications.needs.allClear")} />;
    if (chip !== "all" || bell.actor !== null) return <PhoneEmpty name="kind" icon={BellIcon} title={t("notifications.kindEmpty")} />;
    return <PhoneEmpty name="empty" icon={BellIcon} title={t("notifications.empty")} text={t("phone.bell.emptyText")} />;
}
