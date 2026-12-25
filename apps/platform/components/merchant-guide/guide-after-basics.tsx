"use client";

// =====================================================================
// GuideAfterBasics — everything the guide shows once the basics are done
// =====================================================================
// In order: a phase in progress (First order, or a walk-through phase);
// else this page's one-time offer; else the «دليلك» corner list. Through
// the trial, the day's step (daily/) comes over all of it once a day.
// =====================================================================

import { useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence } from "framer-motion";
import { usePathname, useRouter } from "next/navigation";
import { useTrialOrderCount } from "@/hooks/use-billing";
import { useLanguage } from "@/hooks/use-language";
import { useMetaAdsConnection } from "@/hooks/use-meta-ads";
import { usePrimeConnection } from "@/hooks/use-prime-link";
import { useTenant } from "@/hooks/use-tenant";
import { toast } from "@/hooks/use-toast";
import type { DailyStep } from "@/lib/merchant-guide/daily";
import { firstOrderView, type FirstOrderRecord } from "@/lib/merchant-guide/first-order";
import type { GuideLocale } from "@/lib/merchant-guide/script";
import { hasStoreOrder, storeOrderKey } from "@/lib/order-ring";
import { supabase } from "@/lib/supabase";
import {
    TOUR_PHASES,
    nextTourStop,
    phaseAvailable,
    phaseStops,
    seeStop,
    tourActive,
    tourDone,
    tourFilm,
    tourOfferFor,
    type GuideShopFacts,
    type TourPhase,
    type TourPhaseId,
    type TourRecord,
} from "@/lib/merchant-guide/tours";
import { DailyStrip } from "./daily/daily-strip";
import { useDailySteps } from "./daily/use-daily-steps";
import { GuideFirstOrder } from "./guide-first-order";
import { GuideList, type GuideListItem } from "./guide-list";
import { GuideNote } from "./guide-note";
import { GuideTourSteps } from "./guide-tour";
import { GuideValueMeter } from "./guide-value-meter";
import type { GuideAnswers, GuidePhases } from "@/lib/merchant-guide/progress";
import { usePracticeOrderActions } from "./use-merchant-guide-data";

// Film and all, only when a card is due.
const DailyCard = dynamic(() => import("./daily/daily-card").then((m) => m.DailyCard), { ssr: false });

const FIRST_ORDER = { id: "first_order", labelKey: "guide.phase.firstOrder", minutes: 4 } as const;

export function GuideAfterBasics({
    tenantId,
    userId,
    openedAt,
    answers,
    phases,
    locale,
    soundOn,
    onToggleSound,
    pillLeft,
    onPhases,
    saving,
}: {
    tenantId: string;
    userId: string;
    /** When the basics were finished. */
    openedAt: string | null;
    answers: GuideAnswers;
    phases: GuidePhases;
    locale: GuideLocale;
    soundOn: boolean;
    onToggleSound: () => void;
    pillLeft: number;
    /** Writes the whole phases object. */
    onPhases: (next: GuidePhases) => void;
    saving: boolean;
}) {
    const pathname = usePathname() ?? "/";
    const router = useRouter();
    const { t } = useLanguage();
    const prime = usePrimeConnection();
    const ads = useMetaAdsConnection();
    // Real orders so far (practice orders are never billable), for the meter in «دليلك».
    const ordersQ = useTrialOrderCount(true);
    const { data: tenant } = useTenant();
    const practice = usePracticeOrderActions(tenantId);
    const [now] = useState(() => Date.now());
    const facts: GuideShopFacts = {
        staff: answers.staff === true,
        inShop: answers.channel === "online_and_shop",
        primeLinked: prime.connected,
        adsLinked: !!ads.data,
    };

    const now_iso = (): string => new Date().toISOString();
    const setTour = (id: TourPhaseId, record: TourRecord): void => onPhases({ ...phases, [id]: record });
    const patchFirstOrder = (patch: FirstOrderRecord): void => onPhases({ ...phases, first_order: { ...phases.first_order, ...patch } });

    // Facts load after the page. Wait for Prime's answer; if the check failed, leave
    // the Prime phase out rather than guess which of its stops apply.
    const primeKnown = prime.checked || prime.failed;
    const shown = (p: TourPhase): boolean => phaseAvailable(p, facts) && (p.id !== "prime" || prime.checked);
    const phasesShown = primeKnown ? TOUR_PHASES.filter(shown) : [];

    // The till console shows only its own phase.
    const onTill = pathname === "/till";

    const fo = phases.first_order;
    const foView = firstOrderView(fo, null, null, pathname.startsWith("/orders"), now);
    // A shopper's order still waiting (the count above has only accepted ones) makes the first
    // order a real one: the practice is not offered on top of it, and the day's step is done.
    const askWaiting = !fo?.done_at && !ordersQ.isPending && (ordersQ.data ?? 0) === 0;
    const waitingQ = useQuery({
        queryKey: storeOrderKey(tenantId),
        queryFn: () => hasStoreOrder(supabase, tenantId),
        enabled: askWaiting,
        staleTime: 60_000,
    });
    const realOrder = (ordersQ.data ?? 0) > 0 || waitingQ.data === true;
    // Until both answers are in, nothing about the first order is offered (a failed read counts as none, as the count always has).
    const ordersKnown = !ordersQ.isPending && !(askWaiting && waitingQ.isPending);
    const active = phasesShown.find((p) => tourActive(phases[p.id]) && (!onTill || p.id === "till"));
    const activeStops = active ? phaseStops(active, facts) : [];
    const walking = active && nextTourStop(activeStops, phases[active.id]) ? active : null;
    const tourOf = (id: TourPhaseId): boolean => {
        const phase = TOUR_PHASES.find((p) => p.id === id);
        return !!phase && tourDone(phaseStops(phase, facts), phases[id]);
    };

    const daily = useDailySteps({
        enabled: !onTill && !phases.list_hidden_at,
        tenantId,
        userId,
        openedAt,
        done: { order: !!fo?.done_at || realOrder, delivery: tourOf("courier"), look: tourOf("look") },
        loading: !ordersKnown,
        // Which stops the Prime tour has isn't known until Prime answers; one left open counts as being walked meanwhile.
        busy: tourActive(fo) || walking !== null || (!primeKnown && tourActive(phases.prime)),
    });
    // While the day's step is up or about to be, the page's own offers wait their turn.
    const holdOffers = daily.waiting || daily.card !== null;

    const pick = (id: string): void => {
        if (id === FIRST_ORDER.id) {
            // A fresh offer on Orders; «يلا» there makes the practice orders.
            onPhases({ ...phases, first_order: {} });
            router.push("/orders");
            return;
        }
        const phase = TOUR_PHASES.find((p) => p.id === id);
        if (!phase) return;
        const first = phaseStops(phase, facts)[0];
        setTour(phase.id, { started_at: now_iso(), seen: [] });
        if (first) router.push(first.href);
    };

    const startPractice = async (): Promise<void> => {
        try {
            await practice.start();
        } catch {
            toast.error(t("guide.fo.startFailed"));
            return;
        }
        daily.close();
        onPhases({ ...phases, first_order: { started_at: now_iso(), seen: [] } });
        router.push("/orders");
    };
    const goToStep = (step: DailyStep): void => {
        if (step === "order") {
            void startPractice();
            return;
        }
        daily.close();
        if (step === "products") router.push("/products/new");
        if (step === "delivery") pick("courier");
        if (step === "look") pick("look");
    };
    const putStepOff = (step: DailyStep): void => {
        daily.close();
        // Orders has its own offer of the same practice: one «بعدين» answers both.
        if (step === "order") patchFirstOrder({ later_at: now_iso() });
    };

    const onPage = (): ReactNode => {
        // 1. First order, in progress or offered on Orders.
        if (!onTill && (tourActive(fo) || (!holdOffers && foView.kind === "offer" && ordersKnown && !realOrder))) {
            return (
                <GuideFirstOrder
                    tenantId={tenantId}
                    record={fo}
                    locale={locale}
                    soundOn={soundOn}
                    onToggleSound={onToggleSound}
                    pillLeft={pillLeft}
                    onPatch={patchFirstOrder}
                />
            );
        }

        // 2. A walk-through phase in progress.
        if (walking) {
            const record = phases[walking.id];
            return (
                <GuideTourSteps
                    key={walking.id}
                    label={t(walking.labelKey)}
                    stops={activeStops}
                    record={record}
                    locale={locale}
                    soundOn={soundOn}
                    onToggleSound={onToggleSound}
                    pillLeft={pillLeft}
                    saving={saving}
                    onSee={(stop) => setTour(walking.id, seeStop(activeStops, record, stop.id, now_iso()))}
                />
            );
        }

        // 3. This page's one-time offer.
        const pageOffer = primeKnown && !holdOffers ? tourOfferFor(pathname, phases, facts) : null;
        const offer = pageOffer && shown(pageOffer) ? pageOffer : null;
        if (offer) {
            return (
                <GuideNote
                    key={offer.id}
                    line="tour.offer"
                    title={`${t(offer.labelKey)} · ${t("guide.list.minutes", { count: offer.minutes })}`}
                    film={tourFilm(offer.id)}
                    locale={locale}
                    soundOn={soundOn}
                    onToggleSound={onToggleSound}
                    pillLeft={pillLeft}
                    testId="merchant-guide-offer"
                    primary={{ label: t("guide.fo.start"), onClick: () => setTour(offer.id, { started_at: now_iso(), seen: [] }) }}
                    secondary={{ label: t("guide.fo.later"), onClick: () => setTour(offer.id, { ...phases[offer.id], later_at: now_iso() }) }}
                />
            );
        }

        // 4. The corner list.
        if (phases.list_hidden_at || onTill) return null;
        const items: GuideListItem[] = [
            { ...FIRST_ORDER, done: !!fo?.done_at },
            ...phasesShown.map((p) => ({
                id: p.id,
                labelKey: p.labelKey,
                minutes: p.minutes,
                done: tourDone(phaseStops(p, facts), phases[p.id]),
            })),
        ];
        return (
            <GuideList
                items={items}
                left={pillLeft}
                onPick={pick}
                onHide={() => onPhases({ ...phases, list_hidden_at: now_iso() })}
                streak={daily.view?.streak}
                header={(closeList) => (
                    <>
                        {daily.view && (
                            <DailyStrip
                                view={daily.view}
                                onOpen={() => {
                                    closeList();
                                    daily.open();
                                }}
                            />
                        )}
                        <GuideValueMeter orders={ordersQ.data ?? 0} band={answers.orders} />
                    </>
                )}
            />
        );
    };

    return (
        <>
            {onPage()}
            <AnimatePresence>
                {daily.card && daily.view && (
                    <DailyCard
                        key="daily"
                        card={daily.card}
                        view={daily.view}
                        photos={daily.shop?.photos ?? []}
                        slug={tenant?.slug ?? ""}
                        tenantId={tenantId}
                        orders={ordersQ.data ?? 0}
                        starting={practice.starting}
                        onGo={goToStep}
                        onLater={putStepOff}
                        onShared={daily.markShared}
                        onRung={daily.recheck}
                        onMore={daily.open}
                        onClose={daily.close}
                    />
                )}
            </AnimatePresence>
        </>
    );
}
