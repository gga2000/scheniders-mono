"use client";

import Image from "next/image";
import type { ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { balooArabic, FERMI_DISPLAY } from "@/app/fonts/baloo";
import { FilmClip, FilmFinish } from "@/components/first-run/film";
import { KineticTitle } from "@/components/first-run/kinetic-title";
import { useLanguage } from "@/hooks/use-language";
import type { BusinessTypeId } from "@/lib/business-types";
import { signupShopFilm } from "@/lib/merchant-guide/intro-films";
import type { SignupStep, SignupTemplates } from "@/lib/signup-draft";
import { cn } from "@/lib/utils";
import { TemplateFan } from "./template-fan";
import { TemplateStreet } from "./template-street";
import { TemplateWall } from "./template-wall";
import "./signup-cinema.css";

/** The lit street at night, and the first parcel packed as the phone lights up (public/onboarding). */
const STREET_FILM = "day-done";
const PARCEL_FILM = "day-order";
const TITLE = "text-[clamp(44px,8.4cqw,92px)] font-extrabold leading-[1.15]";

interface SignupCinemaProps {
    step: SignupStep;
    /** What they sell first: it picks the film and the templates. */
    trade: BusinessTypeId;
    templates: SignupTemplates;
    name: string;
    /** `noon.usefermi.com`, or null until there is a name to make one from. */
    address: string | null;
}

/**
 * Beside the sign-up questions on a wide screen: one scene of Fermi's film for
 * each question, with ready templates standing in it (Ali, 26 Dec: "replace it
 * with our cinematic videos, and some of the templates shown in a cinematic
 * way"). What they sell: a shop of that kind, and templates drawn for it. The
 * name: up in lights over a street of shops. The account: a wall of templates
 * above the first parcel, packed.
 */
export function SignupCinema({ step, trade, templates, name, address }: SignupCinemaProps) {
    const { t } = useLanguage();
    const theirs = templates.byTrade[trade] ?? [];
    const scenes: Record<SignupStep, ReactNode> = {
        sells: (
            <Scene film={signupShopFilm(trade)} shade="bg-[linear-gradient(180deg,rgba(11,9,7,0.78)_0%,rgba(11,9,7,0.35)_34%,rgba(11,9,7,0.1)_60%,rgba(11,9,7,0.6)_100%)]">
                <TemplateFan templates={theirs} />
                <h2 className={cn(TITLE, "absolute inset-x-0 top-[13cqw] px-[6cqw] text-center")}>
                    <KineticTitle text={t("signup.film.sells")} delay={0.4} />
                </h2>
            </Scene>
        ),
        shop: (
            <Scene film={STREET_FILM} shade="bg-[linear-gradient(180deg,rgba(11,9,7,0.6)_0%,rgba(11,9,7,0.15)_45%,rgba(11,9,7,0.35)_100%)]">
                <TemplateStreet templates={theirs} />
                <div className="absolute inset-x-0 top-[17cqw] flex flex-col items-center gap-[2.4cqw] px-[6cqw]">
                    <h2 dir="auto" className={cn("signup-sign max-w-full truncate px-[0.3em] text-center text-[clamp(52px,11cqw,120px)] font-extrabold leading-[1.35]", name === "" ? "text-white/30" : "signup-sign-lit")}>
                        {name === "" ? t("signup.look.name") : name}
                    </h2>
                    {/* Holds its place, so nothing moves when the address comes. */}
                    <span className="flex h-11 max-w-full items-center">
                        {address !== null && (
                            <span dir="ltr" className="inline-flex h-11 max-w-full animate-pop-in items-center truncate rounded-full bg-white px-5 font-sans text-[15px] font-semibold text-[#1d1715]">
                                {address}
                            </span>
                        )}
                    </span>
                </div>
            </Scene>
        ),
        account: (
            <Scene film={PARCEL_FILM} shade="bg-[linear-gradient(180deg,rgba(11,9,7,0.85)_0%,rgba(11,9,7,0.2)_55%,rgba(11,9,7,0.9)_100%)]">
                <TemplateWall templates={templates.wall} />
                {/* Fermi's own name stays readable over whatever slides under it. */}
                <div className="absolute left-0 top-0 h-[30cqw] w-[52cqw] bg-[radial-gradient(closest-side_at_22%_28%,rgba(11,9,7,0.92),transparent)]" />
                <h2 className={cn(TITLE, "absolute inset-x-0 bottom-[7cqw] px-[6cqw] text-center [text-shadow:0_6px_40px_rgba(0,0,0,0.6)]")}>
                    <KineticTitle text={t("signup.film.account", { count: templates.count })} delay={0.6} />
                </h2>
            </Scene>
        ),
    };
    return (
        <section
            aria-label={name || t("signup.look.title")}
            data-testid="signup-cinema"
            data-scene={step}
            className={cn(balooArabic.variable, FERMI_DISPLAY, "relative isolate h-full overflow-hidden bg-[#0b0907] text-white [container-type:inline-size]")}
        >
            <AnimatePresence>
                <motion.div
                    key={step === "sells" ? `sells-${trade}` : step}
                    className="absolute inset-0"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, scale: 1.12, filter: "blur(10px)" }}
                    transition={{ duration: 0.9, ease: [0.4, 0, 0.2, 1] }}
                >
                    {scenes[step]}
                </motion.div>
            </AnimatePresence>
            <Image src="/brand/fermi-wordmark.svg" alt="Fermi" width={92} height={28} unoptimized className="absolute left-12 top-10 z-10 brightness-0 invert" />
        </section>
    );
}

function Scene({ film, shade, children }: { film: string; shade: string; children: ReactNode }) {
    return (
        <>
            <FilmClip name={film} active still="end" />
            <div className={cn("absolute inset-0", shade)} />
            <FilmFinish />
            {children}
        </>
    );
}
