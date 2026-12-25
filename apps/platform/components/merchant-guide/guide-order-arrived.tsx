"use client";

import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { useElementSize } from "@scheniders/ui/use-element-size";
import { balooArabic, FERMI_DISPLAY } from "@/app/fonts/baloo";
import { useReducedMotion } from "@/components/first-run/film";
import { OrderPicture } from "@/components/first-run/scenes/order-picture";
import { HillStage } from "@/components/shared/hill-stage";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useIsMobile } from "@/hooks/use-mobile";
import { rangWithin } from "@/hooks/use-notification-chime";
import { SOUND_URLS } from "@/lib/notification-chime";
import type { Order } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { GuideMoment } from "./guide-moment";
import { useArrivedOrder } from "./use-merchant-guide-data";

const EASE = [0.16, 1, 0.3, 1] as const;
/** The app's own bell rings for this order too. Heard this recently, the card comes in without a second ring. */
const JUST_RANG_MS = 4_000;
/** About the width the Orders page gives a card on a laptop. */
const CARD_W = 1180;

/** The card as wide as the Orders page draws it, made smaller to fit the window: squeezed, it loses its last buttons. A phone has its own card. */
function FittedOrder({ order }: { order: Order }) {
    const phone = useIsMobile();
    const [room, { width }] = useElementSize<HTMLDivElement>();
    return (
        <div ref={room} className="w-full">
            {phone ? <OrderPicture order={order} /> : width > 0 && (
                <div style={{ width: CARD_W, zoom: Math.min(1, width / CARD_W) }}>
                    <OrderPicture order={order} />
                </div>
            )}
        </div>
    );
}

/**
 * The order the merchant sent to their own shop lands the way every real one
 * will: the new-order sound, and the order's own card sliding in (Ali's vote,
 * 24 Dec). It used to tick a step in silence.
 */
export function GuideOrderArrived({ tenantId, orderId, soundOn, onNext }: { tenantId: string; orderId: string; soundOn: boolean; onNext: () => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const still = useReducedMotion();
    const { data: order, isError } = useArrivedOrder(tenantId, orderId);
    const rung = useRef(false);

    useEffect(() => {
        if (!order || !soundOn || rung.current) return;
        rung.current = true;
        if (rangWithin(JUST_RANG_MS)) return;
        // Refused until the tab has been clicked once: the card still says it all.
        void new Audio(SOUND_URLS.newOrder).play().catch(() => undefined);
    }, [order, soundOn]);

    // The order can't be read right now: the step has ticked, so just carry on.
    useEffect(() => {
        if (isError) onNext();
    }, [isError, onNext]);

    if (!order) return null;
    return (
        <GuideMoment labelledBy="merchant-guide-arrived-title" testId="merchant-guide-arrived">
            <HillStage className={cn(balooArabic.variable, "grid min-h-full grid-cols-[minmax(0,1fr)] grid-rows-[1fr_auto_1fr] justify-items-center gap-10 px-5 py-10 text-center md:px-10")}>
                <motion.h2
                    id="merchant-guide-arrived-title"
                    dir={dir}
                    className={cn(FERMI_DISPLAY, "self-end text-[clamp(36px,5vw,72px)] font-extrabold leading-[1.15]")}
                    initial={still ? false : { opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: still ? 0 : 1, duration: 0.5, ease: EASE }}
                >
                    {t("guide.arrived.title")}
                </motion.h2>
                <motion.div
                    className="w-full text-left text-foreground"
                    initial={still ? false : { y: -360, opacity: 0, scale: 0.96 }}
                    animate={{ y: 0, opacity: 1, scale: 1 }}
                    transition={{ delay: 0.35, duration: 0.8, ease: EASE }}
                >
                    <FittedOrder order={order} />
                </motion.div>
                <motion.button
                    type="button"
                    onClick={onNext}
                    data-testid="merchant-guide-arrived-next"
                    initial={still ? false : { opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: still ? 0 : 1.2, duration: 0.5, ease: EASE }}
                    className="h-14 self-start rounded-full bg-white px-10 text-lg font-extrabold text-[#1d1715] hover:bg-[#ffd29a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#1d1715]"
                >
                    <span dir={dir}>{t("guide.next")}</span>
                </motion.button>
            </HillStage>
        </GuideMoment>
    );
}
