"use client";

import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ImageIcon } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { foundationDoneCount, FOUNDATION_STEPS, type FoundationStatus } from "@/lib/merchant-guide/foundation";
import { lineText, type GuideLocale } from "@/lib/merchant-guide/script";
import { FOUNDATION_LABELS } from "@/lib/merchant-guide/steps";
import { formatIQD } from "@/lib/utils";
import { GuideCoachCard } from "./guide-coach-card";
import { GuidePill } from "./guide-pill";
import { useFoldedCard, type GuideOpenRequest } from "./guide-setup-store";
import { GuideShopBar } from "./guide-shop-bar";
import type { GuideTrackStep } from "./guide-track";
import { guideShopKey, type GuideFirstProduct } from "./use-merchant-guide-data";
import { useGuideVoice } from "./use-guide-voice";

/**
 * The basics' last step, once «نشر» is pressed in the store editor: the
 * shop as it opens (logo, name, first product) and one «افتح المحل».
 *
 * It takes the place of the editor's publish sheet while a new shop sets
 * up. That sheet listed eleven tips in formal Arabic, three of them red and
 * "fix before publishing", with the guide blurred behind it, and the editor
 * then opened its own "you're live" card over the guide's (Ali, 29 Nov). The
 * tips stay in «صحة المتجر»; a shop past the basics gets the sheet as before.
 */
export function GuideOpenShop({
    tenantId,
    request,
    firstProduct,
    status,
    locale,
    soundOn,
    onToggleSound,
    pillLeft,
    onBack,
    onOpened,
    track,
}: {
    tenantId: string;
    request: GuideOpenRequest;
    firstProduct: GuideFirstProduct | null;
    status: FoundationStatus;
    locale: GuideLocale;
    soundOn: boolean;
    onToggleSound: () => void;
    pillLeft: number;
    /** Back to the light on «نشر», nothing published. */
    onBack: () => void;
    /** The shop is open: the guide moves on to its finish card. */
    onOpened: () => void;
    track?: { steps: readonly GuideTrackStep[]; labels: boolean };
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const queryClient = useQueryClient();
    const [opening, setOpening] = useState(false);
    const [failed, setFailed] = useState(false);
    // Folded into its pill: it stays folded from page to page until another card comes up.
    const [minimized, setMinimized] = useFoldedCard("open-shop");
    const voice = useGuideVoice("open.confirm", lineText("open.confirm", locale), locale, soundOn && !minimized);

    const label = t("guide.phase.foundation");
    const doneCount = foundationDoneCount(status);
    if (minimized) {
        return <GuidePill left={pillLeft} label={label} done={doneCount} total={FOUNDATION_STEPS.length} onOpen={() => setMinimized(false)} />;
    }

    const open = async (): Promise<void> => {
        setOpening(true);
        setFailed(false);
        if (!(await request.publish())) {
            setFailed(true);
            setOpening(false);
            return;
        }
        // The step ticks from the live shop: read it now, so the finish card comes at once.
        await queryClient.invalidateQueries({ queryKey: guideShopKey(tenantId) });
        onOpened();
    };

    const progress = t("guide.progress", { done: FOUNDATION_STEPS.indexOf("open") + 1, total: FOUNDATION_STEPS.length });
    const heading = track ? `${label} · ${progress}` : `${label} · ${t(FOUNDATION_LABELS.open.labelKey)} · ${progress}`;

    return (
        <>
            <GuideCoachCard
                heading={heading}
                voice={voice}
                soundOn={soundOn}
                onToggleSound={onToggleSound}
                checkText={t(FOUNDATION_LABELS.open.checkKey)}
                gain={t("guide.gain.open")}
                box={null}
                dockLeft={pillLeft}
                onBack={opening ? null : onBack}
                track={track}
                next={{ label: t(opening ? "guide.open.going" : "guide.open.go"), onClick: () => void open(), busy: opening }}
                onMinimize={() => setMinimized(true)}
            >
                <div className="grid gap-2" data-testid="merchant-guide-open-shop-card">
                    <GuideShopBar logo={request.logoUrl} name={request.name}>
                        {firstProduct && (
                            <div className="flex items-center gap-2.5 border-t border-neutral-200 pt-2" data-testid="merchant-guide-open-product">
                                <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-lg bg-neutral-100">
                                    {firstProduct.imageUrl ? (
                                        <ThumbImg size={40} src={firstProduct.imageUrl} alt="" className="h-full w-full object-cover" />
                                    ) : (
                                        <ImageIcon className="h-4 w-4 text-neutral-400" aria-hidden="true" />
                                    )}
                                </span>
                                <span className="grid min-w-0 flex-1 gap-0.5 text-left">
                                    <span dir="auto" className="truncate text-sm font-semibold">
                                        {firstProduct.name}
                                    </span>
                                    <span className="text-xs tabular-nums text-neutral-500">{formatIQD(firstProduct.price)}</span>
                                </span>
                            </div>
                        )}
                    </GuideShopBar>
                    {failed ? (
                        <p role="alert" dir={dir} className="text-left text-xs font-medium text-[#FF5A6E]">
                            {t("guide.open.failed")}
                        </p>
                    ) : (
                        <p dir={dir} className="text-left text-xs text-neutral-400">
                            {t("guide.open.later")}
                        </p>
                    )}
                </div>
            </GuideCoachCard>
            <GuidePill left={pillLeft} label={label} done={doneCount} total={FOUNDATION_STEPS.length} />
        </>
    );
}
