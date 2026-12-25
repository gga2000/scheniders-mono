"use client";

import { useEffect, useState } from "react";
import { FERMI_DISPLAY } from "@/app/fonts/baloo";
import { FilmFinish } from "@/components/first-run/film";
import { useDailyVisit } from "@/components/merchant-guide/daily/daily-store";
import { DAILY_FILM } from "@/components/merchant-guide/daily/daily-words";
import { useGuideSetup } from "@/components/merchant-guide/guide-setup-store";
import { KineticTitle } from "@/components/merchant-guide/intro/intro-parts";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/** The step is read after the page. This long without one, there is none (the trial is over, or the guide is hidden). */
const STEP_WAIT_MS = 4000;

interface Said {
    film: string;
    title: string;
    label?: string;
    go?: () => void;
}

/**
 * The day's one step, on one still of Fermi's film: the same step the guide
 * keeps (daily steps, or the basics while the shop is being set up), and its
 * card opens from here instead of coming up over the page.
 */
export function TodayStep({ className }: { className?: string }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const view = useDailyVisit((s) => s.view);
    const openStep = useDailyVisit((s) => s.setOpened);
    const setOnHome = useDailyVisit((s) => s.setOnHome);
    const basics = useGuideSetup((s) => s.step);
    const resume = useGuideSetup((s) => s.resume);

    useEffect(() => {
        setOnHome(true);
        return () => setOnHome(false);
    }, [setOnHome]);

    const [waited, setWaited] = useState(false);
    useEffect(() => {
        const id = window.setTimeout(() => setWaited(true), STEP_WAIT_MS);
        return () => window.clearTimeout(id);
    }, []);

    let said: Said | null = null;
    if (basics) said = { film: "shop", title: t("firstDays.setup.title"), go: resume ?? undefined };
    else if (view?.next) said = { film: DAILY_FILM[view.next], label: t("guide.day.label"), title: t(`guide.day.${view.next}.title`), go: () => openStep(true) };
    else if (view || waited) said = { film: "dusk", title: t("firstDays.waiting.title") };

    return (
        <section data-testid="first-days-step" className={cn("relative isolate flex flex-col justify-end overflow-hidden rounded-[32px] bg-[#14100c] text-[#F4EFE9]", className)}>
            {said && (
                <>
                    {/* eslint-disable-next-line @next/next/no-img-element -- a full-bleed film still, as in first-run/film */}
                    <img key={said.film} src={`/onboarding/${said.film}.jpg`} alt="" aria-hidden="true" className="absolute inset-0 -z-20 h-full w-full animate-fade-in object-cover" />
                    <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#0b0907]/90 via-[#0b0907]/45 to-transparent" />
                    <FilmFinish vignette={false} />
                    <div className="relative grid justify-items-start gap-5 p-8 xl:p-11">
                        {said.label && (
                            <span dir={dir} className={cn(FERMI_DISPLAY, "-mb-3 text-lg font-bold text-[#F4EFE9]/80")}>
                                {said.label}
                            </span>
                        )}
                        <h2 className={cn(FERMI_DISPLAY, "text-[clamp(40px,4.4vw,72px)] font-extrabold leading-[1.12] [text-shadow:0_6px_40px_rgba(0,0,0,0.55)]")}>
                            <KineticTitle key={said.title} text={said.title} />
                        </h2>
                        {said.go && (
                            <button
                                type="button"
                                onClick={said.go}
                                data-testid="first-days-step-go"
                                className="h-14 rounded-full bg-[#E5243B] px-9 text-lg font-extrabold text-white hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                            >
                                <span dir={dir}>{t("guide.fo.start")}</span>
                            </button>
                        )}
                    </div>
                </>
            )}
        </section>
    );
}
