"use client";

import "@/components/first-run/first-run.css";
import { useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { ORDERS_BANDS, bandSaving, type OrdersBand } from "@/lib/merchant-guide/value";
import { cn } from "@/lib/utils";
import { ExampleMoney } from "@/components/first-run/scenes/example-money";
import { ExampleOrders } from "@/components/first-run/scenes/example-orders";
import { StoreAsleep } from "@/components/first-run/scenes/store-asleep";
import { TwoDays } from "@/components/first-run/scenes/two-days";

export const INTRO_SLIDES = ["days", "orders", "money", "store"] as const;
export type IntroSlide = (typeof INTRO_SLIDES)[number];

/**
 * The first thing a new owner sees, before the app and before any question
 * about the shop: four moving pictures of what Fermi does for them (Ali,
 * 16 Dec: "show them instead", intro first). One short line each, no
 * paragraphs. The first asks their orders a day, so its two clocks are
 * their own day; the answer is optional and passed on with «يلا نبدي».
 * It sits over the real app like the welcome, which comes right after.
 */
export function GuideIntro({ onContinue, initial }: { onContinue: (band: OrdersBand | null) => void; initial?: OrdersBand }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [at, setAt] = useState(0);
    const [band, setBand] = useState<OrdersBand | null>(initial ?? null);
    const slide = INTRO_SLIDES[at] ?? "days";
    const last = at === INTRO_SLIDES.length - 1;
    // Until they answer, the day is drawn for a middle shop.
    const saving = bandSaving(band ?? "10_30");

    return (
        <div className="fixed inset-0 z-[47] grid place-items-center-safe overflow-y-auto bg-neutral-950/80 p-4 backdrop-blur-sm" data-testid="merchant-guide-value">
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="merchant-guide-intro-title"
                className="merchant-guide-card grid w-full max-w-[1040px] gap-5 rounded-[28px] bg-[var(--background)] p-6 text-foreground shadow-[0_40px_80px_-20px_rgba(0,0,0,0.7)]"
            >
                <div className="flex items-center gap-3">
                    <div className="flex flex-1 gap-1.5" aria-hidden="true">
                        {INTRO_SLIDES.map((id, i) => (
                            <span key={id} className={cn("h-1.5 flex-1 rounded-full transition-colors duration-300", i <= at ? "bg-neutral-900" : "bg-[var(--card-border)]")} />
                        ))}
                    </div>
                    {!last && (
                        <button
                            type="button"
                            onClick={() => setAt(INTRO_SLIDES.length - 1)}
                            data-testid="merchant-guide-intro-skip"
                            className="rounded-lg px-2 py-1 text-sm font-semibold text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900"
                        >
                            <span dir={dir}>{t("guide.intro.skip")}</span>
                        </button>
                    )}
                </div>

                <div key={slide} className="fr-slide grid gap-5" data-testid={`merchant-guide-intro-${slide}`}>
                    <h2 id="merchant-guide-intro-title" dir={dir} className="text-center text-3xl font-extrabold tracking-tight">
                        {slide === "days" ? t("guide.intro.days.title", { count: saving.savedHoursPerDay }) : t(`guide.intro.${slide}.title`)}
                    </h2>
                    {slide === "days" && <TwoDays saving={saving} />}
                    {slide === "orders" && (
                        <div className="h-[400px] overflow-hidden rounded-3xl">
                            <ExampleOrders count={4} />
                        </div>
                    )}
                    {slide === "money" && (
                        <div className="h-[400px] overflow-hidden rounded-3xl">
                            <ExampleMoney chartClass="h-[290px]" />
                        </div>
                    )}
                    {slide === "store" && <StoreAsleep />}
                </div>

                <div className="flex items-center gap-3">
                    {at > 0 && (
                        <button
                            type="button"
                            onClick={() => setAt(at - 1)}
                            data-testid="merchant-guide-intro-back"
                            className="inline-flex h-12 items-center gap-2 rounded-xl border-[1.5px] border-[var(--card-border)] px-4 text-sm font-bold hover:border-neutral-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900"
                        >
                            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                            <span dir={dir}>{t("guide.back")}</span>
                        </button>
                    )}
                    {slide === "days" && (
                        <div role="radiogroup" aria-label={t("guide.value.ask")} className="flex flex-wrap items-center gap-2">
                            <span dir={dir} className="text-sm font-bold">{t("guide.value.ask")}</span>
                            {ORDERS_BANDS.map((id) => {
                                const on = band === id;
                                return (
                                    <button
                                        key={id}
                                        type="button"
                                        role="radio"
                                        aria-checked={on}
                                        onClick={() => setBand(id)}
                                        data-testid={`merchant-guide-orders-${id}`}
                                        className={cn(
                                            "h-10 rounded-full border-[1.5px] px-4 text-sm font-bold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900",
                                            on ? "border-neutral-900 bg-neutral-900 text-white" : "border-[var(--card-border)] bg-[var(--card-bg)] hover:border-neutral-400",
                                        )}
                                    >
                                        <span dir={dir}>{t(`guide.value.band.${id}`)}</span>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                    <span className="flex-1" />
                    {last ? (
                        <button
                            type="button"
                            onClick={() => onContinue(band)}
                            data-testid="merchant-guide-value-continue"
                            className="fr-pulse h-12 rounded-xl bg-[var(--nav-accent)] px-8 text-base font-extrabold text-neutral-900 hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900"
                        >
                            <span dir={dir}>{t("guide.value.continue")}</span>
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={() => setAt(at + 1)}
                            data-testid="merchant-guide-intro-next"
                            className="inline-flex h-12 items-center gap-2 rounded-xl bg-neutral-900 px-7 text-base font-extrabold text-white hover:bg-neutral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900"
                        >
                            <span dir={dir}>{t("guide.next")}</span>
                            <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
