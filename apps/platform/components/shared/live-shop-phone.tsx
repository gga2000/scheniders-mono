"use client";

import { useEffect, useRef, useState } from "react";
import { FERMI_DISPLAY } from "@/app/fonts/baloo";
import { cn } from "@/lib/utils";
import { PHONE_BEZEL, PhoneFrame } from "./phone-frame";

/** The shop is laid out at a real phone's width, then the whole phone is scaled. */
const SCREEN_W = 390;
const SCREEN_H = 800;
/** How much of the shop a stroll passes over. A page cannot scroll another site's page, so it is laid out this tall and slid. */
const STROLL_H = 2600;
/** Long enough to read the first screen before anything moves. */
const STROLL_AFTER_MS = 2600;
const STROLL_MS = 15_000;

/**
 * The merchant's real shop, live from its own address, on a phone. With
 * `stroll` it slides down the page once and back up, then rests. Nothing in it
 * can be pressed: a link beside it opens the shop.
 */
export function LiveShopPhone({ url, name, title, width, stroll = false, covered = false, className }: {
    /** Null while the shop's address is still being looked up. */
    url: string | null;
    /** The shop's name, shown until the shop has loaded. */
    name: string;
    /** What the frame is, for screen readers. */
    title: string;
    /** The phone's width on the page, in pixels. */
    width: number;
    stroll?: boolean;
    /** Something stands in front of the phone (the finish card's opening film): the shop loads, the stroll waits until it is seen. */
    covered?: boolean;
    className?: string;
}) {
    const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
    const loaded = url !== null && loadedUrl === url;
    const page = useRef<HTMLIFrameElement>(null);
    const scale = (width - 2 * PHONE_BEZEL) / SCREEN_W;

    useEffect(() => {
        const el = page.current;
        if (!el || !stroll || !loaded || covered || typeof el.animate !== "function") return;
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const walk = el.animate([{ transform: "translateY(0)" }, { transform: `translateY(-${STROLL_H - SCREEN_H}px)` }], {
            delay: STROLL_AFTER_MS,
            duration: STROLL_MS,
            easing: "cubic-bezier(0.45, 0, 0.55, 1)",
            direction: "alternate",
            iterations: 2,
        });
        return () => walk.cancel();
    }, [stroll, loaded, covered]);

    return (
        <PhoneFrame width={width} height={SCREEN_H * scale} className={className} screenClassName="overflow-hidden">
            <div className="absolute left-0 top-0 origin-top-left" style={{ width: SCREEN_W, transform: `scale(${scale})` }}>
                {url !== null && (
                    <iframe
                        // Another address is another frame: a frame sent on would leave a step of its own in the browser's Back.
                        key={url}
                        ref={page}
                        src={url}
                        title={title}
                        tabIndex={-1}
                        // Only looked at: a computer that draws its scroll bars would draw one on the phone.
                        scrolling="no"
                        onLoad={() => setLoadedUrl(url)}
                        className="pointer-events-none block border-0"
                        style={{ width: SCREEN_W, height: stroll ? STROLL_H : SCREEN_H }}
                    />
                )}
            </div>
            {!loaded && (
                <div className="absolute inset-0 grid place-content-center justify-items-center gap-4 bg-[#FDF8F0] px-6 text-center" aria-hidden="true">
                    <span dir="auto" className={cn(FERMI_DISPLAY, "text-2xl font-bold text-[#1d1715]")}>{name}</span>
                    <span className="relative h-1 w-24 overflow-hidden rounded-full bg-[#1d1715]/10">
                        <span className="motion-sweep absolute inset-y-0 -left-full w-full bg-gradient-to-r from-transparent via-[#E5243B] to-transparent" />
                    </span>
                </div>
            )}
        </PhoneFrame>
    );
}
