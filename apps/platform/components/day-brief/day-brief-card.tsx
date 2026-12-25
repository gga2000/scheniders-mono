"use client";

import "./day-brief.css";
import { useMemo, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Eye, EyeOff, Trophy, X } from "lucide-react";
import { HillChart } from "@scheniders/ui/hill-chart";
import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import { useReducedMotion } from "@/components/first-run/film";
import { useRunUp } from "@/components/merchant-guide/intro/intro-parts";
import { useFinancialVisibility } from "@/components/providers/financial-visibility-provider";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { baghdadHour } from "@/lib/analytics/dashboard-calculations";
import type { DayBriefLead, DayBriefRow, DayBriefView, HourCount } from "@/lib/day-brief/brief";
import { greetingKey } from "@/lib/greeting";
import { cn } from "@/lib/utils";
import { useYesterdayWin } from "./use-yesterday-win";

/** Fermi's display face, digits included. */
const FACE = "font-[family-name:var(--font-fermi-digits),var(--font-fermi-display),var(--font-geist-sans)]";
/** The last frame of the film's dusk scene. */
export const BRIEF_SKY = "/onboarding/dusk-end.webp";
const COUNT_UP_S = 2.1;
const amount = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

interface CardProps {
    view: DayBriefView;
    /** The person's own name; empty when they have none. */
    name: string;
    /** The shop's owner, spoken to by «you»; the team hears «us». */
    owner: boolean;
    onGo: (href: string) => void;
}

/**
 * The first open of the day: Baghdad wakes up over last night's orders, each
 * hill an hour, then yesterday, then the few things that wait, each with its
 * button. Everything is there within four seconds; a press anywhere ends the
 * motion.
 */
export function DayBriefCard({ open, onClose, ...card }: CardProps & { open: boolean; onClose: () => void }) {
    return (
        <DialogPrimitive.Root open={open} onOpenChange={(next) => !next && onClose()}>
            <DialogPrimitive.Portal>
                <DialogPrimitive.Overlay className="day-brief-dim fixed inset-0 z-[60] bg-[#0b0907]/65 md:backdrop-blur-md" />
                <DialogPrimitive.Content
                    aria-describedby={undefined}
                    // Focus lands on the card, not on its close button: no ring over the sunrise.
                    onOpenAutoFocus={(e) => {
                        e.preventDefault();
                        if (e.currentTarget instanceof HTMLElement) e.currentTarget.focus({ preventScroll: true });
                    }}
                    className={cn(
                        balooArabic.variable,
                        balooDigits.variable,
                        "day-brief-card fixed inset-0 z-[60] m-auto h-[min(710px,calc(100dvh-24px))] w-[min(1020px,calc(100vw-24px))] overflow-y-auto overflow-x-hidden rounded-[32px]! bg-[#1d1715] text-[#fff6ea] shadow-[0_60px_140px_-40px_rgba(0,0,0,0.95)] outline-none!",
                    )}
                    data-testid="day-brief"
                >
                    <Morning {...card} />
                </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
    );
}

/** Mounted with the card, so each opening plays from the night again. */
function Morning({ view, name, owner, onGo }: CardProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const reduced = useReducedMotion();
    const [skipped, setSkipped] = useState(false);
    const [greeting] = useState(() => t(greetingKey(baghdadHour(new Date()))));
    const { lead, yesterday, rows } = view;
    const win = useYesterdayWin();
    const looksBack = yesterday !== null || win !== null;
    const still = skipped || reduced;

    return (
        <div className={cn("relative flex min-h-full flex-col", FACE)} data-still={still || undefined} onPointerDown={() => setSkipped(true)}>
            <Sky />
            <DialogPrimitive.Close
                className="absolute right-4 top-4 z-10 grid h-11 w-11 place-items-center rounded-full bg-black/40 text-white hover:bg-black/60 sm:right-6 sm:top-6"
                aria-label={t("common.close")}
            >
                <X className="h-5 w-5" aria-hidden="true" />
            </DialogPrimitive.Close>

            <header className="relative z-[1] px-6 pr-20 pt-7 sm:px-11 sm:pt-9">
                <p dir={dir} className="text-left text-lg font-semibold text-[#ffe3bf] sm:text-xl">
                    {name ? t("dashboard.greeting.withName", { greeting, name }) : greeting}
                </p>
                <DialogPrimitive.Title asChild>
                    <h2 dir={dir} className="mt-1 text-left text-[40px] font-extrabold leading-[1.12] [text-shadow:0_2px_24px_rgba(0,0,0,0.5)] sm:text-[58px] sm:[@media(max-height:720px)]:text-[46px]">
                        <Headline lead={lead} owner={owner} still={still} />
                    </h2>
                </DialogPrimitive.Title>
            </header>

            {"hours" in lead ? <Hills hours={lead.hours} /> : <Horizon />}

            <div className="relative -mt-px grid shrink-0 gap-6 bg-[#1d1715] px-6 pb-6 pt-3 sm:px-11 sm:pb-9 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:items-end md:gap-12">
                {looksBack && <Yesterday figures={yesterday} win={win} />}
                {rows.length > 0 && (
                    <ul className={cn("grid gap-2.5", !looksBack && "md:col-span-2")}>
                        {rows.map((row, i) => (
                            <WorkRow key={row.id} row={row} first={i === 0} order={i} onGo={onGo} />
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}

/** Fermi's own Baghdad, from the film: the night lifts off it and the sun comes up behind the hills. */
function Sky() {
    const stars = useMemo(() => starField(90), []);
    return (
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-16 top-0 overflow-hidden bg-[linear-gradient(#a8492b,#ffb35c_45%,#4a2f22_70%,#1d1715)]">
            {/* eslint-disable-next-line @next/next/no-img-element -- one small still, fetched ahead of the card by its own address (day-brief.tsx) */}
            <img src={BRIEF_SKY} alt="" className="day-brief-city h-full w-full object-cover object-[50%_18%]" />
            <div className="day-brief-sun absolute bottom-[18%] left-[58%] h-[420px] w-[620px] rounded-full bg-[radial-gradient(closest-side,rgba(255,206,130,0.75),rgba(255,150,70,0.28)_55%,transparent)]" />
            <div className="day-brief-night absolute -inset-px bg-[linear-gradient(#070a1c,#141337_70%,#2a1d42)]" />
            <svg className="day-brief-stars absolute inset-x-0 top-0 h-1/2 w-full" viewBox="0 0 1000 300" preserveAspectRatio="none">
                {stars.map((star, i) => (
                    <circle key={i} {...star} className="fill-white" />
                ))}
            </svg>
            <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(18,10,8,0.85),rgba(18,10,8,0.5)_38%,transparent_66%)]" />
        </div>
    );
}

/** The same stars every morning: drawn from a fixed seed, thicker towards the top. */
function starField(count: number): { cx: number; cy: number; r: number; opacity: number }[] {
    let seed = 7;
    const next = (): number => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
    };
    return Array.from({ length: count }, () => ({
        cx: Math.round(next() * 1000),
        cy: Math.round(next() ** 1.5 * 300),
        r: 0.4 + Math.round(next() * 11) / 10,
        opacity: 0.35 + Math.round(next() * 65) / 100,
    }));
}

function Headline({ lead, owner, still }: { lead: DayBriefLead; owner: boolean; still: boolean }) {
    const { t } = useLanguage();
    if (!("orders" in lead)) {
        return (
            <>
                {t(`dayBrief.${lead.kind}.line`)}
                <span className="block">{t(`dayBrief.${lead.kind}.big`)}</span>
            </>
        );
    }
    return (
        <>
            {lead.kind === "yesterday" ? t("dayBrief.yesterday.line") : t(owner ? "dayBrief.night.owner" : "dayBrief.night.team")}
            <span className="block">
                <OrdersCount count={lead.orders} still={still} />
            </span>
        </>
    );
}

/** «11 طلب», its number large in gold and counting up; «طلب واحد» and «طلبين» are words alone. */
function OrdersCount({ count, still }: { count: number; still: boolean }) {
    const { t } = useLanguage();
    const running = useRunUp(count, COUNT_UP_S);
    const words = t("dayBrief.orders", { count });
    const digits = String(count);
    const at = words.indexOf(digits);
    if (at < 0) return <span className="text-[#ffd29a]">{words}</span>;
    return (
        <>
            {words.slice(0, at)}
            <span className="text-[1.45em] leading-[0.85] tabular-nums text-[#ffd29a]">{still ? count : running}</span>
            {words.slice(at + digits.length)}
        </>
    );
}

/** Orders by hour: the shared hill, its land running into the card's own ground. */
function Hills({ hours }: { hours: readonly HourCount[] }) {
    const { t } = useLanguage();
    const best = hours.reduce((top, h, i) => (h.count > hours[top].count ? i : top), 0);
    const points = hours.map(({ hour, count }) => ({
        label: t(hour < 12 ? "dayBrief.hour.am" : "dayBrief.hour.pm", { hour: hour % 12 === 0 ? 12 : hour % 12 }),
        value: count,
    }));
    // «red» is the shared look with dark land; the sunrise stands where its red would.
    return <HillChart points={points} label={t("dayBrief.chart")} tone="red" highlight={best} className="day-brief-hills min-h-[190px] flex-1" />;
}

/** The land without hills, on a morning with no orders to draw. */
function Horizon() {
    return (
        <div aria-hidden="true" className="relative min-h-[120px] flex-1">
            <svg className="absolute inset-x-0 bottom-0 h-20 w-full" viewBox="0 0 1000 80" preserveAspectRatio="none">
                <path d="M0 52C180 20 320 30 480 46S820 66 1000 26V81H0Z" className="fill-[#1d1715]" />
            </svg>
        </div>
    );
}

/** `win`: what the day beat, in gold beside its name. */
function Yesterday({ figures, win }: { figures: DayBriefView["yesterday"]; win: string | null }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <section className="day-brief-rise">
            <div className="mb-1 flex flex-wrap items-center gap-x-4 text-[17px] font-semibold text-[#d9c4ac]">
                <h3 dir={dir}>{t("dayBrief.yesterday")}</h3>
                {win && (
                    <p className="flex items-center gap-1.5 text-[#ffd29a]" data-testid="day-brief-win">
                        <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span dir={dir}>{win}</span>
                    </p>
                )}
            </div>
            {figures && (
                <div className="flex flex-wrap items-end gap-x-8 gap-y-2">
                    {figures.orders !== null && <Figure value={amount.format(figures.orders)} label={t("dayBrief.yesterday.orders", { count: figures.orders })} />}
                    <Figure value={amount.format(figures.delivered)} label={t("dayBrief.yesterday.delivered")} />
                    {figures.sales !== null && <Sales sales={figures.sales} />}
                </div>
            )}
        </section>
    );
}

function Figure({ value, label }: { value: string; label: string }) {
    const dir = useTextDir();
    return (
        <p>
            <span className="block text-[42px] font-extrabold leading-none tabular-nums">{value}</span>
            <span dir={dir} className="block text-left text-base text-[#d9c4ac]">{label}</span>
        </p>
    );
}

/** Covered until its eye is pressed, with the same switch as every other money number. */
function Sales({ sales }: { sales: number }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { revealed, toggle } = useFinancialVisibility();
    const Icon = revealed ? EyeOff : Eye;
    return (
        <button type="button" onClick={toggle} aria-label={t(revealed ? "dayBrief.sales.hide" : "dayBrief.sales.show")} className="rounded-xl text-left" data-testid="day-brief-sales">
            <span className="flex h-[42px] items-end text-[30px] font-extrabold leading-tight tabular-nums">{revealed ? amount.format(sales) : "••••••"}</span>
            <span className="flex items-center gap-2 text-base text-[#d9c4ac]">
                <span dir={dir}>{t("dayBrief.yesterday.sales")}</span>
                <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
        </button>
    );
}

function WorkRow({ row, first, order, onGo }: { row: DayBriefRow; first: boolean; order: number; onGo: (href: string) => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <li
            className="day-brief-rise flex items-center gap-3.5 rounded-2xl bg-white/[0.07] py-2 pl-4 pr-3"
            style={{ animationDelay: `${(1.5 + order * 0.12).toFixed(2)}s` }}
            data-testid={`day-brief-${row.id}`}
        >
            <span className="min-w-9 text-center text-[28px] font-extrabold leading-tight tabular-nums text-[#ffd29a]">{amount.format(row.count)}</span>
            <span dir={dir} className="min-w-0 flex-1 text-left text-lg font-semibold leading-snug sm:text-[19px]">
                {t(`dayBrief.${row.id}`, { count: row.count })}
            </span>
            <button
                type="button"
                onClick={() => onGo(row.href)}
                className={cn("min-h-11 min-w-[104px] rounded-full px-5 text-[17px] font-bold text-white", first ? "bg-[#e5243d] hover:bg-[#cf1b33]" : "bg-white/15 hover:bg-white/25")}
            >
                {t(`dayBrief.${row.id}.go`)}
            </button>
        </li>
    );
}
