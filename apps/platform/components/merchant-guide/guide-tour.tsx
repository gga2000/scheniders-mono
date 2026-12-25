"use client";

// =====================================================================
// GuideTour — one stop of a walk-through phase (3 to 9) or the staff tour
// =====================================================================
// The light sits on the stop's piece of the page, one line is said, and
// Next moves on (the last stop says Finish). A piece that isn't on the page
// right now (no low stock, no flags yet) still gets its line: the card docks
// in the corner and says the piece shows up once there is something to show.
// «رجوع» re-reads the stops before, and so does a tap on a seen stop in the
// track across the card's top; Next walks forward again.
//
// A stop the merchant does (the delivery prices) walks its clicks instead:
// the light moves on by itself as the editor changes (prices-walk.ts).
//
// «ودّيني هناك» loads the page ahead while the card waits and shows it is
// on its way once pressed: a page opened cold left the card sitting still
// for seconds (Ali, 19 Dec).
// =====================================================================

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Info } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { PRICES_WALK_PLACES, pricesFeeLine, pricesWalkFilled, pricesWalkPart, type PricesWalkPart } from "@/lib/merchant-guide/prices-walk";
import { lineText, type GuideLineId, type GuideLocale } from "@/lib/merchant-guide/script";
import { OPEN_EDITOR_SCREEN_EVENT, STORE_EDITOR_PATH } from "@/lib/merchant-guide/steps";
import { nextTourStop, onTourPage, type TourRecord, type TourStop } from "@/lib/merchant-guide/tours";
import { GuideCoachCard } from "./guide-coach-card";
import { GuidePill } from "./guide-pill";
import { GuidePricesWalk } from "./guide-prices-walk";
import { useGuideSetup } from "./guide-setup-store";
import { GuideSpotlight } from "./guide-spotlight";
import type { GuideTrackStep } from "./guide-track";
import { useGuideVoice } from "./use-guide-voice";
import { useMissingAfterGrace } from "./use-missing-after-grace";
import { useTargetBox } from "./use-target-rect";

/** Whether the address already holds the stop's query (e.g. ?tab=expenses). */
function onStopQuery(href: string, search: URLSearchParams | null): boolean {
    const q = href.split("?")[1];
    if (!q) return true;
    const want = new URLSearchParams(q);
    for (const [k, v] of want) if (search?.get(k) !== v) return false;
    return true;
}

export function GuideTour({
    label,
    stop,
    index,
    count,
    locale,
    soundOn,
    onToggleSound,
    pillLeft,
    onNext,
    onBack,
    track,
    saving,
}: {
    /** The phase's name: "Money", "Your pages"… */
    label: string;
    stop: TourStop;
    index: number;
    count: number;
    locale: GuideLocale;
    soundOn: boolean;
    onToggleSound: () => void;
    pillLeft: number;
    onNext: () => void;
    /** To the stop before; null on the first one. */
    onBack: (() => void) | null;
    /** The phase's stops across the card's top. */
    track?: { steps: readonly GuideTrackStep[]; labels: boolean };
    saving: boolean;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const pathname = usePathname() ?? "/";
    const searchParams = useSearchParams();
    const router = useRouter();
    const [minimized, setMinimized] = useState(false);
    const [going, startGoing] = useTransition();

    // The prices walk reads the editor's delivery screen; the screen being open is "on the page".
    const editorShipping = useGuideSetup((st) => st.editorShipping);
    const editorUnpublished = useGuideSetup((st) => st.editorUnpublished);
    const [feeChecked, setFeeChecked] = useState(false);
    const walking = stop.walk === "prices";
    const atAddress = onTourPage(pathname, stop.path) && onStopQuery(stop.href, searchParams);
    const onPage = walking ? editorShipping !== null : atAddress;
    const part: PricesWalkPart | "done" | null =
        walking && editorShipping !== null
            ? pricesWalkPart({ mode: editorShipping, unpublished: editorUnpublished === true, feeChecked })
            : null;
    const selector = part === "done" ? null : part ? PRICES_WALK_PLACES[part].selector : stop.selector;
    const line: GuideLineId =
        part === "done"
            ? "courier.pricesDone"
            : part === "fee" && editorShipping
              ? pricesFeeLine(editorShipping)
              : part
                ? PRICES_WALK_PLACES[part].line
                : stop.line;

    const box = useTargetBox(onPage && !minimized ? selector : null);
    const missing = useMissingAfterGrace(walking ? null : stop.selector, box !== null);
    const voice = useGuideVoice(line, lineText(line, locale), locale, soundOn && !minimized);

    // Load the stop's page ahead, so «ودّيني هناك» opens it at once.
    useEffect(() => {
        if (!onPage) router.prefetch(stop.href);
    }, [onPage, router, stop.href]);
    const go = (): void => {
        // Already in the store editor: open the screen in place, keeping unsaved edits.
        if (stop.editorScreen && pathname.startsWith(STORE_EDITOR_PATH)) {
            window.dispatchEvent(new CustomEvent(OPEN_EDITOR_SCREEN_EVENT, { detail: stop.editorScreen }));
            return;
        }
        startGoing(() => router.push(stop.href));
    };

    if (minimized) {
        return <GuidePill left={pillLeft} label={label} done={index} total={count} onOpen={() => setMinimized(false)} />;
    }

    const heading = `${label} · ${t(stop.labelKey)} · ${t("guide.progress", { done: index + 1, total: count })}`;
    const last = index === count - 1;
    const finishStop = { label: t(last ? "guide.fo.finish" : "guide.next"), onClick: onNext, busy: saving };
    // The prices walk waits for the merchant's own clicks; only the price, and the end, have a button.
    const next = !onPage
        ? undefined
        : !walking || part === "done"
          ? finishStop
          : part === "fee"
            ? { label: t("guide.next"), onClick: () => setFeeChecked(true) }
            : undefined;
    // Still opening the screen the address names: no «ودّيني هناك» while it loads.
    const arriving = walking && !onPage && atAddress;

    return (
        <>
            {box && <GuideSpotlight box={box} />}
            <GuideCoachCard
                heading={heading}
                voice={voice}
                soundOn={soundOn}
                onToggleSound={onToggleSound}
                checkText={t(walking ? "guide.prices.check" : "guide.tour.check")}
                box={box}
                dockLeft={pillLeft}
                onBack={onBack}
                track={track}
                onGo={!onPage && !arriving ? go : undefined}
                going={going}
                next={next}
                waitingFor={walking && part !== "fee" && part !== "done" ? "click" : "step"}
                done={part === "done"}
                onMinimize={() => setMinimized(true)}
            >
                {part && editorShipping && (
                    <GuidePricesWalk
                        part={part}
                        filled={pricesWalkFilled({ mode: editorShipping, unpublished: editorUnpublished === true, feeChecked })}
                    />
                )}
                {!walking && onPage && missing && (
                    <p dir={dir} className="inline-flex items-start gap-1.5 text-xs text-neutral-300">
                        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {t("guide.tour.notShown")}
                    </p>
                )}
            </GuideCoachCard>
            <GuidePill left={pillLeft} label={label} done={index} total={count} />
        </>
    );
}

/**
 * A walk-through phase from where the merchant stopped: the first stop not
 * seen yet, or one before it they went back to. Going back marks nothing;
 * Next from a stop already seen moves to the one after it.
 */
export function GuideTourSteps({
    stops,
    record,
    onSee,
    ...card
}: {
    stops: readonly TourStop[];
    record: TourRecord | undefined;
    /** Marks the stop seen (and the phase done after the last one). */
    onSee: (stop: TourStop) => void;
    label: string;
    locale: GuideLocale;
    soundOn: boolean;
    onToggleSound: () => void;
    pillLeft: number;
    saving: boolean;
}) {
    const { t } = useLanguage();
    const [viewing, setViewing] = useState<string | null>(null);
    const current = nextTourStop(stops, record);
    if (!current) return null;
    const currentIndex = stops.indexOf(current);
    const viewIndex = viewing === null ? -1 : stops.findIndex((s) => s.id === viewing);
    const index = viewIndex >= 0 && viewIndex < currentIndex ? viewIndex : currentIndex;
    const stop = stops[index];
    const onNext = (): void => {
        if (index < currentIndex) setViewing(index + 1 < currentIndex ? stops[index + 1].id : null);
        else onSee(stop);
    };
    // Seen stops open again on a tap; the first unseen one is where the merchant stopped.
    const track = {
        labels: false,
        steps: stops.map((s, i): GuideTrackStep => ({
            key: s.id,
            label: t(s.labelKey),
            state: i === index ? "now" : i < currentIndex ? "done" : "todo",
            onOpen: i === index || i > currentIndex ? undefined : () => setViewing(i === currentIndex ? null : s.id),
        })),
    };
    return (
        <GuideTour
            {...card}
            key={stop.id}
            stop={stop}
            index={index}
            count={stops.length}
            onNext={onNext}
            onBack={index > 0 ? () => setViewing(stops[index - 1].id) : null}
            track={stops.length > 1 ? track : undefined}
        />
    );
}
