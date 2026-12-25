"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ArrowUpRight, Check, Copy } from "lucide-react";
import { balooArabic, FERMI_DISPLAY } from "@/app/fonts/baloo";
import { FilmClip, FilmFinish, useReducedMotion } from "@/components/first-run/film";
import { HillStage } from "@/components/shared/hill-stage";
import { LiveShopPhone } from "@/components/shared/live-shop-phone";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useIsMobile } from "@/hooks/use-mobile";
import { useStorefrontUrlState } from "@/hooks/use-storefront-url";
import { lineText, type GuideLocale } from "@/lib/merchant-guide/script";
import { reportError } from "@/lib/report-error";
import { cn } from "@/lib/utils";
import { GuideCaption } from "./guide-caption";
import { GuideMoment } from "./guide-moment";
import { GuideSoundButton } from "./guide-sound-button";
import { KineticTitle } from "./intro/intro-parts";
import { useGuideVoice } from "./use-guide-voice";

/** The shop's shutter rolling up at dawn (public/onboarding/opened.mp4, 5 s), over the whole window before the card. */
export const OPENING_FILM = "opened";
/** The opening lasts the whole clip, at its own speed, and lets its last frame land before the card comes in. */
export const OPENING_MS = 5600;
/** A clip that has not started by then is left out, never cut short: the card does not wait on a slow link. */
export const OPENING_START_MS = 3000;
/** Seconds into the clip when the line rises: the shutter is up and the street is lit. */
const TITLE_AT_S = 2;

/** The code as a picture. Its library downloads with this card only. */
function useQrCode(url: string | null): string | null {
    const [code, setCode] = useState<{ url: string; image: string } | null>(null);
    useEffect(() => {
        if (!url) return;
        let live = true;
        import("qrcode")
            .then((qr) => qr.toDataURL(url, { width: 420, margin: 0, color: { dark: "#1d1715", light: "#ffffff" } }))
            .then((image) => live && setCode({ url, image }))
            // The link stands beside it, so the card works without the code.
            .catch(reportError);
        return () => {
            live = false;
        };
    }, [url]);
    return code && code.url === url ? code.image : null;
}

/**
 * The finish of the basics. The reward is the thing the merchant just made:
 * their real shop, open, big on a phone. They set it up on a computer and share
 * it from their own phone, so a code puts it in their hand (Ali's vote, 24 Dec).
 *
 * It opens with the moment itself: a shop's shutter rolls up at dawn over the
 * whole window, and the card comes in once the clip has played (Ali's pick, 25
 * Dec). Behind the film the card is already there, the shop loading on the
 * phone, so nothing waits after it; only its line waits, so it is read out
 * where it can be seen. Left out on a phone, where the window scrolls, and
 * when less motion is asked.
 */
export function GuideDone({
    locale,
    slug,
    tenantId,
    shopName,
    soundOn,
    onToggleSound,
    onClose,
    onFirstOrder,
}: {
    locale: GuideLocale;
    slug: string;
    tenantId: string;
    shopName: string;
    soundOn: boolean;
    onToggleSound: () => void;
    onClose: () => void;
    /** The step that follows the open shop: a first order, tried as a customer (Ali, 16 Dec). */
    onFirstOrder: () => void;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const phone = useIsMobile();
    const { url, resolved } = useStorefrontUrlState(slug, tenantId);
    const [copied, setCopied] = useState<"yes" | "select" | null>(null);
    // Someone already on their phone has nothing to point at the screen with.
    const code = useQrCode(resolved && !phone ? url : null);
    const reduced = useReducedMotion();
    const [opening, setOpening] = useState<"waiting" | "playing" | "over">("waiting");
    const filmOn = opening !== "over" && !reduced && !phone;
    useEffect(() => {
        if (!filmOn) return;
        const id = window.setTimeout(() => setOpening("over"), opening === "playing" ? OPENING_MS : OPENING_START_MS);
        return () => window.clearTimeout(id);
    }, [filmOn, opening]);
    const voice = useGuideVoice("done.title", lineText("done.title", locale), locale, soundOn, filmOn);

    const copy = (): void => {
        navigator.clipboard.writeText(url).then(
            () => setCopied("yes"),
            // Clipboard refused (older browser or no permission): select the
            // link so the merchant can copy it by hand.
            () => setCopied("select"),
        );
    };

    return (
        <GuideMoment labelledBy="merchant-guide-done-title" testId="merchant-guide-done" dark={filmOn}>
            {/* The card waits under the film: nothing in it can be reached until the film is over, and it is not painted,
                so only dark shows at the window's rounded edge. The shop still loads on its phone. */}
            <div inert={filmOn} className={cn(balooArabic.variable, "relative grid grid-cols-[minmax(0,1fr)] rounded-[inherit] md:h-full md:grid-cols-2")}>
                <HillStage className={cn("flex h-[420px] flex-col items-center gap-7 px-6 pt-9 md:h-full", filmOn && "invisible")}>
                    <h2 id="merchant-guide-done-title" dir={dir} className={cn(FERMI_DISPLAY, "text-center text-[clamp(40px,4.8vw,64px)] font-extrabold leading-[1.1]")}>
                        {t("guide.done.title")}
                    </h2>
                    <LiveShopPhone url={resolved ? url : null} name={shopName} title={t("guide.done.preview")} width={phone ? 240 : 300} stroll covered={filmOn} />
                </HillStage>

                <div className={cn("relative grid grid-cols-[minmax(0,1fr)] content-center justify-items-center gap-5 px-6 pb-7 pt-14 text-center md:px-10 md:pt-7", filmOn && "invisible")}>
                    <div className="absolute right-4 top-4">
                        <GuideSoundButton soundOn={soundOn} speaking={voice.speaking} onToggle={onToggleSound} tone="light" />
                    </div>
                    <GuideCaption voice={voice} className="text-center text-base font-semibold" />
                    {!phone && (
                        <figure className="grid justify-items-center gap-3">
                            <div className="grid h-[212px] w-[212px] place-items-center rounded-[28px] bg-white p-5 shadow-[0_18px_50px_-22px_rgba(29,23,21,0.45)] ring-1 ring-[#1d1715]/10">
                                {code && (
                                    // eslint-disable-next-line @next/next/no-img-element -- a data: picture; next/image has nothing to do
                                    <img src={code} alt={t("guide.done.scan")} className="h-full w-full animate-fade-in" data-testid="merchant-guide-done-code" />
                                )}
                            </div>
                            <figcaption dir={dir} className={cn(FERMI_DISPLAY, "text-[22px] font-bold")}>
                                {t("guide.done.scan")}
                            </figcaption>
                        </figure>
                    )}

                    <div className="flex h-12 w-full max-w-[380px] items-center gap-1 rounded-full bg-[#f5efe4] pe-1.5 ps-1.5">
                        <a
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={t("guide.done.view")}
                            title={t("guide.done.view")}
                            data-testid="merchant-guide-open-shop"
                            className="grid h-9 w-9 shrink-0 place-items-center rounded-full hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5243B]"
                        >
                            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                        </a>
                        <input
                            readOnly
                            dir="ltr"
                            value={url.replace(/^https?:\/\//, "")}
                            aria-label={t("guide.done.copy")}
                            onFocus={(e) => e.currentTarget.select()}
                            ref={(el) => {
                                if (el && copied === "select") el.select();
                            }}
                            className="min-w-0 flex-1 bg-transparent text-center text-sm font-semibold outline-none"
                        />
                        <button
                            type="button"
                            onClick={copy}
                            data-testid="merchant-guide-copy-link"
                            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[#1d1715] px-3.5 text-[13px] font-bold text-white hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5243B]"
                        >
                            {copied === "yes" ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                            {t(copied === "yes" ? "guide.done.copiedShort" : "guide.done.copyShort")}
                        </button>
                    </div>

                    <div className="grid justify-items-center gap-1.5">
                        <button
                            type="button"
                            onClick={onFirstOrder}
                            data-testid="merchant-guide-done-first-order"
                            className="inline-flex h-14 items-center gap-2.5 rounded-full bg-[#E5243B] px-9 text-lg font-extrabold text-white hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d1715]"
                        >
                            <span dir={dir}>{t("guide.done.firstOrder")}</span>
                            <ArrowRight className="h-5 w-5" aria-hidden="true" />
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            data-testid="merchant-guide-done-close"
                            className="h-9 rounded-full px-5 text-sm font-semibold text-[#1d1715]/60 hover:text-[#1d1715] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5243B]"
                        >
                            <span dir={dir}>{t("guide.done.later")}</span>
                        </button>
                    </div>
                </div>

                <AnimatePresence>
                    {filmOn && (
                        <motion.div
                            key="opening"
                            aria-hidden="true"
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.9, ease: "easeOut" }}
                            // Rounded like the window and isolated: a playing video escapes a rounded clip from further up.
                            className="pointer-events-none absolute inset-0 isolate z-10 overflow-hidden rounded-[inherit] bg-[#0b0907]"
                            data-testid="merchant-guide-done-opening"
                        >
                            <FilmClip name={OPENING_FILM} active still="end" onPlaying={() => setOpening((now) => (now === "waiting" ? "playing" : now))} />
                            <FilmFinish />
                            <div className="absolute inset-x-0 bottom-0 h-1/2 bg-[linear-gradient(180deg,transparent,rgba(11,9,7,0.72))]" />
                            {opening === "playing" && (
                                <div className={cn(FERMI_DISPLAY, "absolute inset-x-0 bottom-[11%] px-8 text-center text-[clamp(56px,7vw,104px)] font-extrabold leading-[1.1] text-white [text-shadow:0_6px_40px_rgba(0,0,0,0.55)]")}>
                                    <KineticTitle text={t("guide.done.title")} delay={TITLE_AT_S} />
                                </div>
                            )}
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </GuideMoment>
    );
}
