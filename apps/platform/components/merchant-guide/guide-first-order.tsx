"use client";

// =====================================================================
// GuideFirstOrder — phase 2 of the guide, on the Orders page and the desk
// =====================================================================
// Offers three practice orders on the first visit to Orders after the
// basics, then walks five stops (lib/merchant-guide/first-order.ts): what
// each status means, an order from the merchant's own store, confirming one,
// switching on the WhatsApp bot, and printing at the dispatch desk. Linking a
// delivery company waits for the «التوصيل» phase in «دليلك» (Ali, 17 Dec). Ending the phase bins the practice orders and the store test orders.
// The back arrow re-reads a finished stop; Next returns to the current one.
// =====================================================================

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useIsMutating } from "@tanstack/react-query";
import { AnimatePresence } from "framer-motion";
import { CheckCheck, ExternalLink, FlaskConical, Loader2, MessageCircle } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useAutoSend } from "@/hooks/use-auto-send";
import { useIsMobile } from "@/hooks/use-mobile";
import { useSidebarCollapsed } from "@/hooks/use-sidebar-collapsed";
import { usePrimeConnection } from "@/hooks/use-prime-link";
import { shipsWithPrime, useDispatchCourier } from "@/hooks/use-dispatch-courier";
import { ORDERS_LIST_MUTATION_KEY } from "@/hooks/orders-list-coverage";
import { toast } from "@/hooks/use-toast";
import {
    FIRST_ORDER_PLACES,
    FIRST_ORDER_STOPS,
    ORDER_WALK,
    dispatchPlace,
    firstOrderDoneCount,
    firstOrderView,
    storeOrderId,
    type FirstOrderCourier,
    type FirstOrderFacts,
    type FirstOrderReadStop,
    type FirstOrderRecord,
    type FirstOrderStop,
} from "@/lib/merchant-guide/first-order";
import { LazyPart } from "@/components/layout/lazy-part";
import { menuStop } from "@/lib/merchant-guide/route";
import { lineText, type GuideLineId, type GuideLocale } from "@/lib/merchant-guide/script";
import { cn } from "@/lib/utils";
import { GuideCoachCard } from "./guide-coach-card";
import { useGuideSetup } from "./guide-setup-store";
import { GuideNote } from "./guide-note";
import { GuidePill } from "./guide-pill";
import { GuideSpotlight } from "./guide-spotlight";
import { GuideStatusesWalk } from "./guide-statuses-walk";
import { useGuideVoice } from "./use-guide-voice";
import { usePracticeOrderActions, usePracticeOrders, useStoreOrderLink } from "./use-merchant-guide-data";
import { useFirstTargetBox, useTargetBox } from "./use-target-rect";
import { useMissingAfterGrace } from "./use-missing-after-grace";

/** Draws the real order card, which only the Orders page otherwise downloads. */
const loadArrived = () => import("./guide-order-arrived").then((m) => m.GuideOrderArrived);

type Patch = (patch: FirstOrderRecord) => void;

export function GuideFirstOrder({
    tenantId,
    record,
    locale,
    soundOn,
    onToggleSound,
    pillLeft,
    onPatch,
}: {
    tenantId: string;
    record: FirstOrderRecord | undefined;
    locale: GuideLocale;
    soundOn: boolean;
    onToggleSound: () => void;
    pillLeft: number;
    /** Merges into phases.first_order. */
    onPatch: Patch;
}) {
    const pathname = usePathname() ?? "/";
    const { t } = useLanguage();
    const startedAt = record?.started_at && !record.done_at ? record.started_at : null;
    const ordersQ = usePracticeOrders(tenantId, startedAt);
    const actions = usePracticeOrderActions(tenantId);
    const autoSend = useAutoSend();
    const prime = usePrimeConnection();
    const dispatch = useDispatchCourier();
    // Captured once per render pass for the "Later" check; a day-long wait needs no ticking clock.
    const [now] = useState(() => Date.now());
    // A finished stop the merchant went back to with the back arrow.
    const [viewing, setViewing] = useState<FirstOrderStop | null>(null);
    // The stage the statuses walk was put away on; the pill brings it back there.
    const [walkAside, setWalkAside] = useState<number | null>(null);
    const [walkStart, setWalkStart] = useState<number | null>(null);
    // The WhatsApp switch is read before a stop shows, so a done stop never
    // flashes; so is the Prime link, which picks the desk stop's line.
    const facts: FirstOrderFacts | null = autoSend.isLoading || !(prime.checked || prime.failed) ? null : { autoSendOn: autoSend.enabled };
    const view = firstOrderView(record, ordersQ.isSuccess ? (ordersQ.data ?? null) : null, facts, pathname.startsWith("/orders"), now);

    // Their own store's order came in while the guide was waiting for it: shown once, as it lands.
    const storeOrder = ordersQ.data ? storeOrderId(ordersQ.data) : undefined;
    const [arrival, setArrival] = useState<{ known: string | null | undefined; show: string | null }>({ known: undefined, show: null });
    if (storeOrder !== undefined && storeOrder !== arrival.known) {
        setArrival({ known: storeOrder, show: arrival.known === null ? storeOrder : null });
    }
    const arrivalSeen = useCallback(() => setArrival((a) => ({ ...a, show: null })), []);

    const start = async (): Promise<void> => {
        try {
            // Trying again after the practice orders ran out first bins that run's store orders.
            if (startedAt) await actions.end(startedAt);
            await actions.start();
            onPatch({ started_at: new Date().toISOString(), seen: [] });
        } catch {
            toast.error(t("guide.fo.startFailed"));
        }
    };
    const finish = async (): Promise<void> => {
        try {
            await actions.end(startedAt ?? undefined);
            onPatch({ done_at: new Date().toISOString() });
        } catch {
            toast.error(t("guide.saveFailed"));
        }
    };

    switch (view.kind) {
        case "none":
            return null;
        case "offer":
            return (
                <GuideNote
                    line="fo.offer"
                    title={t("guide.fo.title")}
                    body={t("guide.fo.offerBody")}
                    locale={locale}
                    soundOn={soundOn}
                    onToggleSound={onToggleSound}
                    pillLeft={pillLeft}
                    primary={{ label: actions.starting ? t("guide.fo.starting") : t("guide.fo.start"), onClick: start, busy: actions.starting }}
                    secondary={{ label: t("guide.fo.later"), onClick: () => onPatch({ later_at: new Date().toISOString() }) }}
                />
            );
        case "expired":
            return (
                <GuideNote
                    line="fo.expired"
                    title={t("guide.fo.expiredTitle")}
                    locale={locale}
                    soundOn={soundOn}
                    onToggleSound={onToggleSound}
                    pillLeft={pillLeft}
                    primary={{ label: actions.starting ? t("guide.fo.starting") : t("guide.fo.tryAgain"), onClick: start, busy: actions.starting }}
                    secondary={{ label: t("guide.fo.close"), onClick: finish }}
                />
            );
        case "finished":
            return (
                <GuideNote
                    line="fo.done"
                    title={t("guide.fo.finishedTitle")}
                    locale={locale}
                    soundOn={soundOn}
                    onToggleSound={onToggleSound}
                    pillLeft={pillLeft}
                    primary={{ label: t("guide.fo.finish"), onClick: finish, busy: actions.ending }}
                />
            );
        case "stop": {
            if (arrival.show !== null) {
                return (
                    <LazyPart
                        load={loadArrived}
                        when
                        props={{ tenantId, orderId: arrival.show, soundOn, onNext: arrivalSeen }}
                        onFail={arrivalSeen}
                        silent
                    />
                );
            }
            // Stops before the current one are all done: any of them may be re-read.
            const currentIndex = FIRST_ORDER_STOPS.indexOf(view.stop);
            const shown = viewing !== null && FIRST_ORDER_STOPS.indexOf(viewing) < currentIndex ? viewing : view.stop;
            const shownIndex = FIRST_ORDER_STOPS.indexOf(shown);
            const review = shown !== view.stop;
            const done = firstOrderDoneCount(record ?? {}, ordersQ.data ?? [], facts ?? { autoSendOn: false });
            // What each status means takes the whole screen; every other stop is a card beside the thing it lights.
            const walk = shown === "statuses" && pathname.startsWith(FIRST_ORDER_PLACES.statuses.path);
            const endWalk = (): void => {
                setWalkStart(null);
                if (review) setViewing(null);
                else onPatch({ seen: [...(record?.seen ?? []), "statuses"] });
            };
            return (
                <>
                    <AnimatePresence>
                        {walk && walkAside === null && (
                            <GuideStatusesWalk
                                key="statuses"
                                start={walkStart ?? (review ? ORDER_WALK.length - 1 : 0)}
                                locale={locale}
                                soundOn={soundOn}
                                onToggleSound={onToggleSound}
                                onMinimize={setWalkAside}
                                onEnd={endWalk}
                            />
                        )}
                    </AnimatePresence>
                    {walk && walkAside !== null && (
                        <GuidePill
                            left={pillLeft}
                            label={t("guide.phase.firstOrder")}
                            done={done}
                            total={FIRST_ORDER_STOPS.length}
                            onOpen={() => {
                                setWalkStart(walkAside);
                                setWalkAside(null);
                            }}
                        />
                    )}
                    {!walk && (
                        <FirstOrderStopCard
                            key={shown}
                            stop={shown}
                            review={review}
                            onBack={shownIndex > 0 ? () => setViewing(FIRST_ORDER_STOPS[shownIndex - 1]) : null}
                            onReturn={() => setViewing(null)}
                            done={done}
                            locale={locale}
                            soundOn={soundOn}
                            onToggleSound={onToggleSound}
                            pillLeft={pillLeft}
                            onSeen={(stop) => onPatch({ seen: [...(record?.seen ?? []), stop] })}
                            deskCourier={shipsWithPrime(prime, dispatch.courier) ? "prime" : "other"}
                        />
                    )}
                </>
            );
        }
    }
}

function FirstOrderStopCard({
    stop,
    review,
    onBack,
    onReturn,
    done,
    locale,
    soundOn,
    onToggleSound,
    pillLeft,
    onSeen,
    deskCourier,
}: {
    stop: FirstOrderStop;
    /** A finished stop, re-read: it explains again but asks for nothing. */
    review: boolean;
    /** To the stop before; null on the first one. */
    onBack: (() => void) | null;
    /** From a finished stop, back to the current one. */
    onReturn: () => void;
    done: number;
    locale: GuideLocale;
    soundOn: boolean;
    onToggleSound: () => void;
    pillLeft: number;
    onSeen: (stop: FirstOrderReadStop) => void;
    /** Who the dispatch desk will ship with: the shop's setting, or Prime when linked. */
    deskCourier: FirstOrderCourier;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const pathname = usePathname() ?? "/";
    const router = useRouter();
    const autoSend = useAutoSend();
    const phone = useIsMobile();
    const sidebarCollapsed = useSidebarCollapsed();
    const [minimized, setMinimized] = useState(false);
    const place = FIRST_ORDER_PLACES[stop];
    const target = stop === "dispatch" ? dispatchPlace(deskCourier) : { selector: place.selector, line: place.line };

    // While a confirm is being saved, the clicked card's button is gone and
    // the next practice card's would light up, inviting a second confirm: the
    // light waits until the save comes back and the stop ticks.
    const statusSaving = useIsMutating({ mutationKey: [...ORDERS_LIST_MUTATION_KEY, "status"] }) > 0;
    const lightSelector = stop === "confirm" && !review && statusSaving ? null : target.selector;

    // A stop with nothing to light up (the store order) happens on any page.
    const onPage = target.selector === null || pathname.startsWith(place.path);
    const box = useTargetBox(onPage && !minimized ? lightSelector : null);
    const missing = useMissingAfterGrace(lightSelector, box !== null);

    // Off the stop's page, the light walks there through the menu, the way
    // the basics do: the merchant clicks it and learns where it lives
    // (new-merchant test, 29 Nov: the desk stop jumped there). A plain link
    // shows only when the menu can't be found.
    const way = !onPage && !review ? menuStop(place.menu, { pathname, phone, sidebarCollapsed, emptyRead: false }) : null;
    const wayHit = useFirstTargetBox(way && !minimized ? way.targets.map((w) => w.selector) : null);
    const wayTarget = way && wayHit && wayHit.index >= 0 ? (way.targets[wayHit.index] ?? null) : null;
    const lostWay = useMissingAfterGrace(way ? way.id : null, wayHit !== null);

    const autoOff = !review && stop === "whatsapp" && !autoSend.isLoading && !autoSend.enabled;
    const line: GuideLineId = way ? (wayTarget?.line ?? way.idle) : autoOff ? "fo.whatsappOff" : target.line;

    // The desk ticks only practice orders while this stop practises there.
    const setPracticeDesk = useGuideSetup((s) => s.setPracticeDesk);
    const practisingOnDesk = stop === "dispatch" && !review && pathname.startsWith(place.path);
    useEffect(() => {
        if (!practisingOnDesk) return;
        setPracticeDesk(true);
        return () => setPracticeDesk(false);
    }, [practisingOnDesk, setPracticeDesk]);
    const voice = useGuideVoice(line, lineText(line, locale), locale, soundOn && !minimized);

    const label = t("guide.phase.firstOrder");
    if (minimized) {
        return <GuidePill left={pillLeft} label={label} done={done} total={FIRST_ORDER_STOPS.length} onOpen={() => setMinimized(false)} />;
    }

    const heading = `${label} · ${t(place.labelKey)} · ${t("guide.progress", { done: FIRST_ORDER_STOPS.indexOf(stop) + 1, total: FIRST_ORDER_STOPS.length })}`;
    // The confirm button sits on a practice card; a filter or a status tab can hide it.
    const hiddenCard = !review && stop === "confirm" && onPage && missing;
    const next = review
        ? { label: t("guide.next"), onClick: onReturn }
        : !onPage
            ? undefined
            : stop === "whatsapp"
              ? { label: t("guide.fo.switchOn"), onClick: autoSend.toggle, busy: autoSend.isToggling || autoSend.isLoading }
              : undefined;

    const later = !review && onPage && stop === "whatsapp" ? { label: t("guide.fo.notNow"), onClick: () => onSeen("whatsapp") } : undefined;

    const lit = way ? (wayHit?.box ?? null) : box;
    const raised = lit !== null && !!wayTarget?.raised;

    return (
        <>
            {lit && <GuideSpotlight box={lit} raised={raised} />}
            <GuideCoachCard
                heading={heading}
                voice={voice}
                soundOn={soundOn}
                onToggleSound={onToggleSound}
                checkText={t(place.checkKey)}
                box={lit}
                dockLeft={pillLeft}
                onBack={onBack}
                waitingFor={way ? "click" : undefined}
                onLost={lostWay ? () => router.push(place.path) : undefined}
                raised={raised}
                next={next}
                later={later}
                done={review}
                onMinimize={() => setMinimized(true)}
            >
                {stop === "store_order" && !review && <StoreOrderButton />}
                {stop === "whatsapp" && onPage && review && <WhatsAppBubble />}
                {stop === "whatsapp" && onPage && !review && (
                    <>
                        {autoOff && (
                            <p dir={dir} className="text-sm text-neutral-300">
                                {lineText("fo.whatsapp", locale)}
                            </p>
                        )}
                        <WhatsAppBubble />
                        <span dir={dir} className={cn("inline-flex items-center gap-1.5 text-xs font-semibold", autoSend.enabled ? "text-[#25D366]" : "text-neutral-400")}>
                            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            {t(autoSend.enabled ? "guide.fo.autoOn" : "guide.fo.autoOff")}
                        </span>
                        {/* The switch is the shop's real one: say so before it is pressed (new-merchant test, 29 Nov). */}
                        <p dir={dir} className="text-left text-xs text-neutral-300">
                            {t("guide.fo.autoNote")}
                        </p>
                    </>
                )}
                {stop === "dispatch" && onPage && !review && (
                    <p dir={dir} className="text-xs text-neutral-300">
                        {t("guide.fo.multiNote")}
                    </p>
                )}
                {hiddenCard && (
                    <p dir={dir} className="inline-flex items-center gap-1.5 text-xs text-neutral-300">
                        <FlaskConical className="h-3.5 w-3.5 shrink-0 text-purple-300" aria-hidden="true" />
                        {t("guide.fo.findCard")}
                    </p>
                )}
            </GuideCoachCard>
            <GuidePill left={pillLeft} label={label} done={done} total={FIRST_ORDER_STOPS.length} />
        </>
    );
}

/** Opens the shop's own store in a new tab, in draft view: an order there is a test order. */
function StoreOrderButton() {
    const { t } = useLanguage();
    const dir = useTextDir();
    const link = useStoreOrderLink(true);
    const CLASS =
        "inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#E5243B] px-4 text-sm font-bold text-white hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";
    if (link.isError) {
        return (
            <button type="button" onClick={() => void link.refetch()} className={CLASS}>
                <span dir={dir}>{t("guide.fo.storeLinkFailed")}</span>
            </button>
        );
    }
    return (
        <div className="grid gap-2">
            {link.data ? (
                <a href={link.data} target="_blank" rel="noopener noreferrer" data-testid="merchant-guide-open-store" className={CLASS}>
                    <span dir={dir}>{t("guide.fo.openStore")}</span>
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
            ) : (
                <span className={cn(CLASS, "opacity-60")} aria-busy="true">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span dir={dir}>{t("guide.fo.openStore")}</span>
                </span>
            )}
            <span dir={dir} className="inline-flex items-center gap-1.5 text-xs text-neutral-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                {t("guide.fo.storeWaiting")}
            </span>
        </div>
    );
}

/** The confirmation message as the customer sees it, drawn. */
function WhatsAppBubble() {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <div dir={dir} aria-hidden="true" className="grid gap-1.5 rounded-xl bg-[#0B141A] p-3">
            <div className="text-[11px] font-semibold text-[#25D366]">{t("guide.fo.bubbleShop")}</div>
            <div className="max-w-[88%] rounded-lg rounded-tl-none bg-[#202C33] px-3 py-2 text-[13px] leading-snug text-neutral-100">
                {t("guide.fo.bubbleText")}
                <div className="mt-1 flex justify-end">
                    <CheckCheck className="h-3.5 w-3.5 text-[#53BDEB]" />
                </div>
            </div>
            <div className="grid max-w-[88%] grid-cols-2 gap-1.5">
                <span className="rounded-lg bg-[#202C33] py-1.5 text-center text-[13px] font-semibold text-[#53BDEB]">{t("guide.fo.bubbleConfirm")}</span>
                <span className="rounded-lg bg-[#202C33] py-1.5 text-center text-[13px] font-semibold text-[#53BDEB]">{t("guide.fo.bubbleCancel")}</span>
            </div>
        </div>
    );
}
