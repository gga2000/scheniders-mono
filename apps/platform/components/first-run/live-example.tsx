"use client";

import "./first-run.css";
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import { balooArabic } from "@/app/fonts/baloo";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { DISPLAY, KineticTitle } from "@/components/merchant-guide/intro/intro-parts";
import { FilmFinish, PageFilm } from "./film";

/**
 * A page with nothing on it yet (Ali, 16 Dec: show, don't tell; make it
 * look like nothing they have used). On top, a band of Fermi's own film
 * with one line and the one next step; under it the page itself, drawn
 * working with example data and stamped as an example.
 *
 * The example is drawn, never data: it is in no query, count or export,
 * and the first real row replaces this whole block. Words come from
 * `<prefix>.title|cta|stamp`; words between asterisks in the title
 * are lit in gold.
 */
export function LiveExample({
    prefix,
    film,
    testId,
    action,
    fade = true,
    children,
}: {
    prefix: string;
    /** The page's clip, public/onboarding/page-<film>.mp4: plays once, then holds its last frame. */
    film: "orders" | "customers" | "products" | "finances";
    testId: string;
    /** The one next step: a click on this page, or a link to another. Left out for a member who may not take it. */
    action?: { kind: "click"; onClick: () => void } | { kind: "link"; href: string };
    /** Fade the example's foot into the page, for examples that run on below the fold. */
    fade?: boolean;
    children: ReactNode;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const cta =
        "relative inline-flex h-14 items-center gap-2.5 overflow-hidden rounded-full bg-[#E5243B] px-8 text-base font-extrabold text-white shadow-[0_20px_50px_-16px_rgba(229,36,59,0.9),inset_0_1px_0_rgba(255,255,255,0.35)] transition hover:scale-[1.03] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";
    const ctaInside = (
        <>
            <span className="fr-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/35 to-transparent" />
            {action?.kind === "click" && <Plus className="relative h-5 w-5" aria-hidden="true" />}
            <span dir={dir} className={cn("relative", DISPLAY)}>{t(`${prefix}.cta`)}</span>
            {action?.kind === "link" && <ArrowRight className="relative h-5 w-5" aria-hidden="true" />}
        </>
    );

    return (
        <div className={cn(balooArabic.variable, "grid gap-6 px-2 pb-10 pt-4")} data-testid={testId}>
            <section className="relative isolate h-[300px] overflow-hidden rounded-[32px] bg-[#0b0907] text-[#F4EFE9] shadow-[0_40px_80px_-40px_rgba(0,0,0,0.65)]">
                <div className="absolute inset-0 scale-[1.04]">
                    <PageFilm name={`page-${film}`} />
                </div>
                <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(90deg,rgba(11,9,7,0.88)_0%,rgba(11,9,7,0.6)_38%,rgba(11,9,7,0.1)_75%)]" />
                <FilmFinish />
                <div className="relative flex h-full flex-col items-start justify-center gap-7 px-14">
                    <h2 dir={dir} className={cn("max-w-[20ch] text-start text-[clamp(44px,4.4vw,64px)] font-extrabold leading-[1.15] [text-shadow:0_4px_30px_rgba(0,0,0,0.5)]", DISPLAY)}>
                        <KineticTitle text={t(`${prefix}.title`)} />
                    </h2>
                    {action?.kind === "link" && (
                        <Link href={action.href} data-testid={`${testId}-action`} className={cta}>
                            {ctaInside}
                        </Link>
                    )}
                    {action?.kind === "click" && (
                        <button type="button" onClick={action.onClick} data-testid={`${testId}-action`} className={cta}>
                            {ctaInside}
                        </button>
                    )}
                </div>
            </section>

            <div className="relative">
                <span className="mb-4 inline-flex items-center gap-2 rounded-full bg-neutral-900/[0.06] px-3.5 py-1.5 text-[13px] font-bold text-neutral-600 dark:bg-white/10 dark:text-muted-foreground">
                    <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#c9924f]" />
                    <span dir={dir}>{t(`${prefix}.stamp`)}</span>
                </span>
                <div className={cn(fade && "[mask-image:linear-gradient(180deg,#000_calc(100%-96px),transparent)]")}>{children}</div>
            </div>
        </div>
    );
}
