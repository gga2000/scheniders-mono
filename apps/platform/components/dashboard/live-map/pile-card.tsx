"use client";

import { useEffectEvent, useLayoutEffect, useRef } from "react";
import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { FERMI_DISPLAY } from "@/app/fonts/baloo";
import type { MapOrder } from "@/lib/analytics/map-arrivals";
import { getOrderAge } from "@/lib/order-format-utils";
import { cn, formatCount } from "@/lib/utils";
import { MOTION, springEasing } from "@scheniders/ui/motion";
import { flyFromPlace, type TakeOff } from "./fly-from-place";

export const CARD_HEIGHT = 68;
export const CARD_GAP = 8;

/** One of the newest orders. It lies at its place on the pile, or first comes flying from its governorate. */
export function PileCard({ order, place, price, slot, coming, onPoint }: {
    order: MapOrder;
    /** The governorate's name; none for an order without one. */
    place: string | null;
    /** Only where money is shown. */
    price: number | null;
    /** Its place on the pile, 0 on top. The third is on its way out. */
    slot: number;
    /** Set while it is on its way: how many came with it, and from where on the screen. */
    coming: { orders: number; from: () => TakeOff; onOff: () => void; onDown: () => void } | null;
    onPoint: (pointed: boolean) => void;
}) {
    const { language } = useLanguage();
    const dir = useTextDir();
    const card = useRef<HTMLLIElement>(null);
    const tag = useRef<HTMLSpanElement>(null);
    const words = useRef<HTMLSpanElement>(null);

    const fly = useEffectEvent(() => {
        if (!coming || !card.current || !words.current) return;
        return flyFromPlace(card.current, { tag: tag.current, words: words.current, ...coming.from(), onOff: coming.onOff, onDown: coming.onDown });
    });
    // Once, when it appears: later changes only move it down the pile.
    useLayoutEffect(() => fly(), []);

    return (
        <li
            ref={card}
            className={cn("absolute inset-x-0 top-0 rounded-2xl bg-[#fffdf8] text-[#1d1715]", !coming && "starting:opacity-0")}
            style={{
                height: CARD_HEIGHT,
                zIndex: 3 - slot,
                transform: `translateY(${slot * (CARD_HEIGHT + CARD_GAP)}px) scale(${1 - slot * 0.03})`,
                opacity: [1, 0.5][slot] ?? 0,
                transition: `transform ${MOTION.spread}s ${springEasing()}, opacity ${MOTION.slow}s`,
            }}
        >
            <QuietLink
                href={`/orders?order=${order.id}`}
                dir={dir}
                onPointerEnter={() => onPoint(true)}
                onPointerLeave={() => onPoint(false)}
                className="relative flex h-full items-center rounded-2xl px-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd29a]"
            >
                <span ref={words} className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="grid min-w-0 flex-1 gap-0.5 text-start">
                        <bdi className="max-w-full justify-self-start truncate text-[15px] font-bold leading-tight">{order.customer_name || "—"}</bdi>
                        <span className="truncate text-xs text-[#1d1715]/60">{[place, getOrderAge(order.created_at, language)].filter(Boolean).join(" · ")}</span>
                    </span>
                    {price !== null && <span className="shrink-0 font-(family-name:--font-fermi-digits) text-xl font-bold tabular-nums">{formatCount(price)}</span>}
                </span>
                {place && (
                    <span aria-hidden="true" className={cn(FERMI_DISPLAY, "pointer-events-none absolute inset-0 grid place-items-center text-sm font-bold")}>
                        <span ref={tag} className="flex gap-1.5 whitespace-nowrap opacity-0">
                            {place}
                            {coming && coming.orders > 1 && <bdi>+{coming.orders}</bdi>}
                        </span>
                    </span>
                )}
            </QuietLink>
        </li>
    );
}
