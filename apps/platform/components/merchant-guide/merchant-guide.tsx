"use client";

// =====================================================================
// MerchantGuide — the setup guide that runs on the app's own pages
// =====================================================================
// Phase 1 ("the basics") walks a new shop owner through three real steps:
// shop name and logo (typed right on the card, guide-shop-step.tsx), a first
// product, and publishing. Delivery prices wait
// for the follow-up delivery tour (Ali, 28 Nov).
// Each step lights up the real field, says one line (Ali's recorded voice,
// or a caption), and ticks only when the shop itself shows it is done
// (lib/merchant-guide/foundation.ts). Off a step's page the light walks the
// way there, one real click at a time (lib/merchant-guide/route.ts). «رجوع»
// retraces the way back on every card, to the welcome questions from the
// first step, and the track across the card's top opens a finished step on a
// tap (Ali, 29 Nov). The basics can't be skipped, but the card can be tucked
// away into the corner pill while the merchant works.
//
// Who sees it: the store's admins, on a computer or a phone, on a shop whose
// basics are not finished. On a phone the card rests at the bottom of the
// screen and the light shows the field. A shop that is already complete never sees it, unless
// someone opens any page with ?guide=start to replay it.
//
// Right after the logo, the look card (guide-look-step.tsx): three whole
// looks for what the shop sells, to open and pick from, or to carry on with
// the shop's own one (Ali's vote, 25 Dec). It is not a step: nothing waits on it.
//
// Once the first product is in, a short practice (guide-find-product.tsx)
// drops the merchant on Orders to find their own way back to it.
//
// On the last step, «نشر» in the store editor hands its publish to the guide
// (guide-setup-store.ts), and the guide's own card opens the shop
// (guide-open-shop.tsx).
//
// Phase 2 ("First order", guide-first-order.tsx) follows once the basics'
// finish card is closed: three practice orders and a walk through a day's
// work on the Orders page and the dispatch desk.
// =====================================================================

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { useSideReadsHeld } from "@/lib/first-load-hold";
import { useLanguage } from "@/hooks/use-language";
import { useBusinessTypes } from "@/hooks/use-tenant";
import { useIsMobile } from "@/hooks/use-mobile";
import { useIsMobileEditor } from "@/hooks/use-is-mobile-editor";
import { useSidebarCollapsed } from "@/hooks/use-sidebar-collapsed";
import { toast } from "@/hooks/use-toast";
import {
    FOUNDATION_STEPS,
    canRevisit,
    cardBefore,
    foundationDoneCount,
    lookCardDue,
    nextFoundationStep,
    withProductKept,
    type BasicsCard,
    type FoundationStep,
} from "@/lib/merchant-guide/foundation";
import { FOUNDATION_LABELS, STORE_EDITOR_PATH, STORE_LOOKS_PATH, guideHiddenOn } from "@/lib/merchant-guide/steps";
import type { GuideAnswers, GuideProgress } from "@/lib/merchant-guide/progress";
import type { OrdersBand } from "@/lib/merchant-guide/value";
import { forgetIntroSeen, readIntroSeen, shopFilmFor, writeIntroSeen, type IntroSeen } from "@/lib/merchant-guide/intro-films";
import { ownerNameGuess } from "@/lib/merchant-guide/welcome-path";
import { LazyPart } from "@/components/layout/lazy-part";
import { useOverPages } from "@/components/layout/over-pages";
import { GuideDone } from "./guide-done";
import { GuideAfterBasics } from "./guide-after-basics";
import { GuideFindProduct } from "./guide-find-product";
import { GuideFoundationStep } from "./guide-foundation-step";
import { useBillingLock } from "@/hooks/use-billing-lock";
import { useTenant } from "@/hooks/use-tenant";
import { isBillingExempt } from "@/lib/billing-exempt";
import { GuideOpenShop } from "./guide-open-shop";
import { GuidePill } from "./guide-pill";
import { GuideProductLanded } from "./guide-product-landed";
import { GuideShopStep } from "./guide-shop-step";
import { GuideStaffTour } from "./guide-staff-tour";
import { useGuideEventLog } from "./use-guide-event-log";
import { useLookAround } from "./use-look-around";
import { reachedGuideEvents } from "@/lib/merchant-guide/events";
import { GuideWelcome } from "./guide-welcome";
import { loadIntro } from "./load-guide";
import { useGuideSetup } from "./guide-setup-store";
import type { GuideTrackStep } from "./guide-track";
import {
    saveOwnerName,
    useGuideProgress,
    useGuideShop,
    useSaveGuideProgress,
    type GuidePatch,
} from "./use-merchant-guide-data";

/** The film and its sample orders: only a new owner's first visit downloads them. */
/** The look card and the wall's pictures: downloaded once the logo is in. */
const loadLookStep = () => import("./guide-look-step").then((m) => m.GuideLookStep);

/** The staff tour ships now: staff who joined before it are not interrupted. */
const STAFF_TOUR_SINCE = "2026-11-09T00:00:00Z";

/** Sidebar widths from components/layout/sidebar.tsx, plus its 16px inset and a gap. */
function pillLeftFor(pathname: string, collapsed: boolean, isMobile: boolean, isMobileEditor: boolean): number {
    // Phones hide the sidebar behind the menu button.
    if (isMobile) return 16;
    if (pathname.startsWith(STORE_EDITOR_PATH)) {
        // Below 1024px the editor keeps its page list in a sheet; above, the list is 264px wide.
        return isMobileEditor ? 16 : 264 + 24;
    }
    return (collapsed ? 72 : 256) + 16 + 24;
}

export function MerchantGuide() {
    const pathname = usePathname() ?? "/";
    const router = useRouter();
    const searchParams = useSearchParams();
    const { user, tenantId, role, profile, refreshProfile } = useAuth();
    const { language, t } = useLanguage();
    const isMobile = useIsMobile();
    const isMobileEditor = useIsMobileEditor();
    const collapsed = useSidebarCollapsed();
    const locale = language === "ar" ? "ar" : "en";
    const userId = user?.id ?? null;

    const isAdmin = role === "admin";
    // Staff get only their own short tour, and only staff who joined after it shipped.
    const staffTour = !isAdmin && !!role && !!user?.created_at && user.created_at >= STAFF_TOUR_SINCE;
    // The till console hides the guide, except for its own phase after the basics (see GuideAfterBasics).
    const onTill = pathname === "/till";
    const held = useSideReadsHeld();
    // A shop locked for payment has most pages shut: the guide walked its
    // owner off the pay page, to pages that only show the lock.
    const { data: tenant } = useTenant();
    const { data: lock } = useBillingLock(!!tenant && !isBillingExempt(tenant.plan));
    const enabled = (isAdmin || staffTour) && !!tenantId && !!userId && (onTill || !guideHiddenOn(pathname)) && !held;
    const pillLeft = pillLeftFor(pathname, collapsed, isMobile, isMobileEditor);
    const progressQ = useGuideProgress(tenantId, userId, enabled);
    const progress = progressQ.data ?? null;
    const finished = !!progress?.foundation_done_at;
    const shopQ = useGuideShop(tenantId, isAdmin && enabled && progressQ.isSuccess && !progress?.done_seen_at, !!progress && !finished);
    const { save, saving } = useSaveGuideProgress(tenantId, userId);
    // A finished basics step the merchant went back to with the back arrow.
    // Only steps before the one they stopped at count; it lives for this visit.
    const [viewing, setViewing] = useState<FoundationStep | null>(null);
    // The practice after the first product, opened again with «رجوع» once it was
    // done (Ali, 16 Dec), and whether it was started over. Held here: the card
    // itself unmounts while Orders loads.
    const [practiceAgain, setPracticeAgain] = useState<"no" | "shown" | "started">("no");
    // «بعدين» on the logo, before the saved record comes back.
    const [logoLaterNow, setLogoLaterNow] = useState(false);
    // The look card opened again with «رجوع» once it was behind them, and the
    // card left out for this visit when its download failed.
    const [lookAgain, setLookAgain] = useState(false);
    const [lookSkipped, setLookSkipped] = useState(false);
    // «رجوع» from the first step: the welcome questions again, answers kept.
    const [askAgain, setAskAgain] = useState(false);
    const [savingName, setSavingName] = useState(false);
    // The moving intro that opens the first visit, watched to its end (or skipped to it), with
    // «كم طلب يجيك باليوم؟» as answered (or left) on it. Kept on this device for this person,
    // so a reload before the questions doesn't play the film again (audit, 25 Dec).
    const introOwner = tenantId && userId ? `${tenantId}:${userId}` : null;
    const [intro, setIntro] = useState<{ owner: string | null; seen: IntroSeen | null }>({ owner: null, seen: null });
    if (intro.owner !== introOwner) {
        setIntro({ owner: introOwner, seen: tenantId && userId ? readIntroSeen(tenantId, userId) : null });
    }
    const introDone = intro.seen !== null;
    const ordersBand = intro.seen?.band ?? null;
    // The intro's morning shop is the merchant's own kind of shop.
    const shopFilm = shopFilmFor(useBusinessTypes());

    const persist = useCallback(
        (patch: GuidePatch) => {
            save(patch).catch(() => toast.error(t("guide.saveFailed")));
        },
        [save, t],
    );

    // ?guide=start replays the guide from the welcome, then drops the flag
    // from the address so a reload doesn't replay it again.
    const replayRequested = searchParams?.get("guide") === "start";
    const replayed = useRef(false);
    useEffect(() => {
        if (!replayRequested || !enabled || !progressQ.isSuccess || replayed.current) return;
        replayed.current = true;
        persist({ answers: {}, foundation_done_at: null, done_seen_at: null, phases: {} });
        // From the very start: the film too.
        if (tenantId && userId) forgetIntroSeen(tenantId, userId);
        setIntro({ owner: introOwner, seen: null });
        const rest = new URLSearchParams(searchParams?.toString());
        rest.delete("guide");
        const query = rest.toString();
        router.replace(query ? `${pathname}?${query}` : pathname);
    }, [replayRequested, enabled, progressQ.isSuccess, persist, searchParams, router, pathname, tenantId, userId, introOwner]);

    // ?guide=show (from Settings) brings «دليلك» back after it was hidden.
    const showRequested = searchParams?.get("guide") === "show";
    const shown = useRef(false);
    useEffect(() => {
        if (!showRequested || !enabled || !progressQ.isSuccess || shown.current) return;
        shown.current = true;
        const rest = { ...(progress?.phases ?? {}) };
        delete rest.list_hidden_at;
        persist({ phases: rest });
        const params = new URLSearchParams(searchParams?.toString());
        params.delete("guide");
        const query = params.toString();
        router.replace(query ? `${pathname}?${query}` : pathname);
    }, [showRequested, enabled, progressQ.isSuccess, progress?.phases, persist, searchParams, router, pathname]);

    // The product step, once done in the basics, stays done (withProductKept).
    const shopStatus = shopQ.data?.status ?? null;
    const productKept = !!progress?.phases.product_ready_at;
    const status = useMemo(() => (shopStatus ? withProductKept(shopStatus, productKept) : null), [shopStatus, productKept]);
    const logoLater = logoLaterNow || !!progress?.phases.logo_later_at;
    const next = status ? nextFoundationStep(status, logoLater) : null;
    const welcomed = !!progress?.answers.channel;

    // Tell the pages which basics step is running, so the editor and the
    // new-product page can simplify themselves while a new shop sets up.
    const showing = enabled && progressQ.isSuccess && !progress?.done_seen_at;
    const setupStep = showing && welcomed && !finished ? next : null;
    const setStep = useGuideSetup((s) => s.setStep);
    const openRequest = useGuideSetup((s) => s.openRequest);
    const setOpenRequest = useGuideSetup((s) => s.setOpenRequest);
    useEffect(() => {
        setStep(setupStep);
        return () => setStep(null);
    }, [setupStep, setStep]);

    // The first ready product in the basics, saved once. A save that crossed another write of
    // the phases can lose it: it is written again when the next saved progress lacks it.
    const productMarkedOn = useRef<GuideProgress | null>(null);
    useEffect(() => {
        if (!progress || !welcomed || finished || !shopStatus?.product || progress.phases.product_ready_at) return;
        if (productMarkedOn.current === progress) return;
        productMarkedOn.current = progress;
        persist({ phases: { ...progress.phases, product_ready_at: new Date().toISOString() } });
    }, [progress, welcomed, finished, shopStatus?.product, persist]);

    // The basics just finished: remember it once, so the guide stops checking.
    const markedDone = useRef(false);
    useEffect(() => {
        if (welcomed && status && next === null && !finished && !markedDone.current) {
            markedDone.current = true;
            persist({ foundation_done_at: new Date().toISOString() });
        }
    }, [welcomed, status, next, finished, persist]);

    // The quiet record of how far this person got (owners and managers only:
    // a staff tour has no basics).
    const storyShowing = showing && isAdmin && !welcomed && !askAgain && !introDone && !!status && !(!progress && next === null);
    const reached = useMemo(
        () =>
            reachedGuideEvents({
                storyShowing,
                storyAnswered: introDone || !!progress?.answers.orders,
                welcomed,
                status,
                finished,
                doneSeen: !!progress?.done_seen_at,
            }),
        [storyShowing, introDone, progress?.answers.orders, welcomed, status, finished, progress?.done_seen_at],
    );
    useGuideEventLog(tenantId, userId, enabled && isAdmin && progressQ.isSuccess, reached);

    // The first product went in while the guide was watching: shown once, there and then.
    const [productSeen, setProductSeen] = useState<boolean | null>(null);
    const [landed, setLanded] = useState(false);
    if (status && status.product !== productSeen) {
        setProductSeen(status.product);
        if (productSeen === false && status.product && setupStep !== null) setLanded(true);
    }

    const practiceDone = !!progress?.phases.find_product?.done_at;
    const stepShown = viewing !== null && next !== null && status && canRevisit(viewing, next, status) ? viewing : next;
    // The first product is in: a short practice, from Orders to adding the second one.
    const practising = viewing === null && !!status?.product && (!practiceDone || practiceAgain !== "no");
    // The look card, right after the logo: due until a look is picked or the shop's own one kept.
    const lookPicked = !!progress?.phases.look_picked_at;
    const lookShowing =
        setupStep !== null && viewing === null && !practising && !lookSkipped && !!status && (lookAgain || lookCardDue(status, lookPicked));
    const pagedStep = setupStep !== null && !practising && !lookShowing && stepShown !== "shop" ? stepShown : null;
    const { looking, resume } = useLookAround(pagedStep, pathname);
    const setResume = useGuideSetup((s) => s.setResume);
    useEffect(() => {
        setResume(looking ? resume : null);
        return () => setResume(null);
    }, [looking, resume, setResume]);

    if (!enabled || !progressQ.isSuccess || !tenantId || !userId || lock?.locked) return null;

    const soundOn = progress?.sound_on ?? true;
    const toggleSound = (): void => persist({ sound_on: !soundOn });

    const phases = progress?.phases ?? {};
    if (onTill && (!isAdmin || !progress?.done_seen_at)) return null;
    if (!isAdmin) {
        return (
            <GuideStaffTour
                record={phases.staff}
                locale={locale}
                soundOn={soundOn}
                onToggleSound={toggleSound}
                pillLeft={pillLeft}
                saving={saving}
                onRecord={(staff) => persist({ phases: { ...phases, staff } })}
            />
        );
    }

    // The basics are behind them: the optional phases, their offers and «دليلك».
    if (progress?.done_seen_at) {
        return (
            <GuideAfterBasics
                tenantId={tenantId}
                userId={userId}
                openedAt={progress.foundation_done_at}
                answers={progress.answers}
                phases={phases}
                locale={locale}
                soundOn={soundOn}
                onToggleSound={toggleSound}
                pillLeft={pillLeft}
                saving={saving}
                onPhases={(next) => persist({ phases: next })}
            />
        );
    }

    if (finished) {
        return (
            <GuideDone
                locale={locale}
                slug={shopQ.data?.slug ?? ""}
                tenantId={tenantId}
                shopName={shopQ.data?.working?.brand_kit?.identity?.name?.trim() ?? ""}
                soundOn={soundOn}
                onToggleSound={toggleSound}
                onClose={() => persist({ done_seen_at: new Date().toISOString() })}
                onFirstOrder={() => {
                    // The practice orders are offered on Orders once this card is behind them.
                    persist({ done_seen_at: new Date().toISOString() });
                    router.push("/orders");
                }}
            />
        );
    }

    if (!status || !shopQ.data) return null;
    const shop = shopQ.data;

    if (!welcomed || askAgain) {
        // A shop that is already complete is never interrupted.
        if (!welcomed && !progress && next === null) return null;
        // Signup gave the owner the shop's name: that one is asked for again.
        const knownName = ownerNameGuess(profile?.display_name, [shop.businessName, shop.working?.brand_kit?.identity?.name]);
        const begin = async (answers: GuideAnswers, name: string): Promise<void> => {
            if (name !== profile?.display_name?.trim()) {
                setSavingName(true);
                try {
                    await saveOwnerName(userId, name);
                } catch {
                    toast.error(t("guide.nameSaveFailed"));
                    return;
                } finally {
                    setSavingName(false);
                }
                void refreshProfile();
            }
            persist({ answers: { ...answers, orders: ordersBand ?? progress?.answers.orders } });
            setAskAgain(false);
        };
        // First visit: the moving intro, then the questions.
        if (!welcomed && !introDone) {
            return (
                <LazyPart
                    load={loadIntro}
                    when
                    props={{
                        shopFilm,
                        onContinue: (band: OrdersBand | null) => {
                            writeIntroSeen(tenantId, userId, { band });
                            setIntro({ owner: introOwner, seen: { band } });
                        },
                    }}
                    // No film on a dropped connection: the questions come straight away. Not kept:
                    // the film was never seen, so a later visit still opens with it.
                    onFail={() => {
                        setIntro({ owner: introOwner, seen: { band: null } });
                        useOverPages.getState().leave();
                    }}
                    silent
                />
            );
        }
        return (
            <GuideWelcome
                key={askAgain ? "again" : "first"}
                locale={locale}
                soundOn={soundOn}
                onToggleSound={toggleSound}
                saving={saving || savingName}
                initialName={knownName}
                initial={askAgain ? progress?.answers : undefined}
                onStart={(answers, name) => void begin(answers, name)}
            />
        );
    }

    if (next === null || stepShown === null) return null;

    if (landed && shop.firstProduct) {
        return (
            <GuideProductLanded
                shopName={shop.working?.brand_kit?.identity?.name?.trim() || shop.businessName}
                logoUrl={shop.working?.brand_kit?.identity?.logo_url?.trim() ?? ""}
                product={shop.firstProduct}
                onNext={() => setLanded(false)}
            />
        );
    }

    // Moving to another card drops a pending «نشر» from the editor: nothing was published.
    const showStep = (step: FoundationStep): void => {
        setOpenRequest(null);
        setPracticeAgain("no");
        setLookAgain(false);
        setViewing(step === next ? null : step);
    };
    // «رجوع» on every card: the way back the merchant came (cardBefore).
    const backFrom =
        (card: BasicsCard) =>
        (): void => {
            const before = cardBefore(card, { logoLater, practiceDone });
            if (before === "welcome") setAskAgain(true);
            else if (before === "practice") {
                setViewing(null);
                setPracticeAgain(practiceDone ? "shown" : "no");
            }
            else if (before === "look") {
                setOpenRequest(null);
                setViewing(null);
                setLookAgain(true);
            }
            else showStep(before);
        };
    // The three steps across the card's top; a finished one opens on a tap.
    const track = (shown: FoundationStep | null): { steps: GuideTrackStep[]; labels: boolean } => ({
        labels: true,
        steps: FOUNDATION_STEPS.map((step) => ({
            key: step,
            label: t(FOUNDATION_LABELS[step].labelKey),
            state: step === shown ? "now" : status[step] ? "done" : "todo",
            onOpen:
                step !== shown && (canRevisit(step, next, status) || (step === next && (viewing !== null || practiceAgain !== "no")))
                    ? () => showStep(step)
                    : undefined,
        })),
    });

    // «نشر» pressed in the editor on the last step: the guide's card opens the shop.
    if (openRequest && next === "open") {
        return (
            <GuideOpenShop
                tenantId={tenantId}
                request={openRequest}
                firstProduct={shop.firstProduct}
                status={status}
                locale={locale}
                soundOn={soundOn}
                onToggleSound={toggleSound}
                pillLeft={pillLeft}
                onBack={() => setOpenRequest(null)}
                onOpened={() => setOpenRequest(null)}
                track={track("open")}
            />
        );
    }

    if (practising) {
        return (
            <GuideFindProduct
                record={phases.find_product}
                status={status}
                locale={locale}
                soundOn={soundOn}
                onToggleSound={toggleSound}
                pillLeft={pillLeft}
                saving={saving}
                startedAgain={practiceAgain === "started"}
                onStartAgain={() => setPracticeAgain("started")}
                onRecord={(find_product) => {
                    // Next on a practice opened again goes on to where the merchant stopped.
                    if (practiceAgain !== "no" && find_product.done_at !== phases.find_product?.done_at) setPracticeAgain("no");
                    persist({ phases: { ...phases, find_product } });
                }}
                onBack={backFrom("practice")}
                track={track(null)}
            />
        );
    }

    if (lookShowing) {
        // The wall is the whole of the card's choice: there the guide waits in its pill.
        if (pathname === STORE_LOOKS_PATH) {
            return (
                <GuidePill
                    left={pillLeft}
                    label={t("guide.phase.foundation")}
                    done={foundationDoneCount(status)}
                    total={FOUNDATION_STEPS.length}
                    onOpen={() => router.push("/dashboard")}
                />
            );
        }
        return (
            <LazyPart
                load={loadLookStep}
                when
                props={{
                    tenantId,
                    onBack: backFrom("look"),
                    onDone: () => {
                        setLookAgain(false);
                        if (!lookPicked) persist({ phases: { ...phases, look_picked_at: new Date().toISOString() } });
                    },
                }}
                // On a dropped connection the steps go on without it, and a later visit asks again.
                onFail={() => setLookSkipped(true)}
                silent
            />
        );
    }

    const putLogoOff = (): void => {
        setLogoLaterNow(true);
        persist({ phases: { ...phases, logo_later_at: new Date().toISOString() } });
    };

    if (stepShown === "shop") {
        return (
            <GuideShopStep
                key={stepShown}
                tenantId={tenantId}
                done={status.shop}
                revisit={stepShown !== next}
                logoLater={logoLater}
                onLater={putLogoOff}
                onBack={backFrom(stepShown)}
                onReturn={() => setViewing(null)}
                track={track(stepShown)}
                status={status}
                working={shop.working}
                businessName={shop.businessName}
                locale={locale}
                soundOn={soundOn}
                onToggleSound={toggleSound}
                pillLeft={pillLeft}
            />
        );
    }

    if (looking) {
        return (
            <GuidePill
                left={pillLeft}
                label={t("guide.phase.foundation")}
                done={foundationDoneCount(status)}
                total={FOUNDATION_STEPS.length}
                onOpen={resume}
            />
        );
    }

    return (
        <GuideFoundationStep
            key={stepShown}
            step={stepShown}
            done={status[stepShown]}
            revisit={stepShown !== next}
            onBack={backFrom(stepShown)}
            onReturn={() => setViewing(null)}
            track={track(stepShown)}
            status={status}
            locale={locale}
            soundOn={soundOn}
            onToggleSound={toggleSound}
            pillLeft={pillLeft}
        />
    );
}
