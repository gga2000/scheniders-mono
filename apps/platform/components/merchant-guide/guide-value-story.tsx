"use client";

import { useState } from "react";
import { Compass, Moon } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { OLD_PER_ORDER, OLD_STEP_IDS, ORDERS_BANDS, bandSaving, type OrdersBand } from "@/lib/merchant-guide/value";
import { cn } from "@/lib/utils";

/** The same seven lines on both sides: what the old day costs, and what Fermi does about it. */
const FERMI_HOW: Record<(typeof OLD_STEP_IDS)[number], "self" | "click"> = {
    chat: "self",
    log: "self",
    courier: "click",
    receipt: "click",
    track: "self",
    money: "self",
    where: "self",
};

/**
 * The first thing a new owner sees, before any question about the shop:
 * their day today next to the same day on Fermi, counted with their own
 * orders a day (Ali, 16 Dec: show the value first, then guide the setup).
 * It sits over the real app like the welcome, which comes right after.
 */
export function GuideValueStory({ onContinue, initial }: { onContinue: (band: OrdersBand) => void; initial?: OrdersBand }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [band, setBand] = useState<OrdersBand | null>(initial ?? null);
    // Until they answer, the days are drawn for a middle shop.
    const day = bandSaving(band ?? "10_30");

    return (
        <div className="fixed inset-0 z-[47] grid place-items-center-safe overflow-y-auto bg-black/50 p-4" data-testid="merchant-guide-value">
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="merchant-guide-value-title"
                className="merchant-guide-card grid w-full max-w-[920px] gap-4 rounded-2xl bg-[var(--card-bg)] p-6 text-foreground shadow-[0_30px_60px_-20px_rgba(0,0,0,0.6)]"
            >
                <div className="flex items-center gap-3">
                    <span className="merchant-guide-mark" aria-hidden="true">
                        <Compass className="h-5 w-5 text-[var(--nav-accent)]" />
                    </span>
                    <h2 id="merchant-guide-value-title" dir={dir} className="min-w-0 flex-1 text-left text-xl font-bold">
                        {t("guide.value.title")}
                    </h2>
                </div>

                <div className="grid gap-2">
                    <p dir={dir} className="text-left text-sm font-semibold">{t("guide.value.ask")}</p>
                    <div role="radiogroup" aria-label={t("guide.value.ask")} className="flex flex-wrap gap-2">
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
                                        "h-10 rounded-xl border-[1.5px] px-4 text-sm font-bold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900",
                                        on
                                            ? "border-neutral-900 bg-neutral-900 text-white"
                                            : "border-[var(--card-border)] bg-[var(--background)] text-foreground hover:border-neutral-400",
                                    )}
                                >
                                    <span dir={dir}>{t(`guide.value.band.${id}`)}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                    <section className="grid content-start rounded-2xl border border-[var(--card-border)] bg-[var(--background)] p-4" data-testid="merchant-guide-value-old">
                        <h3 dir={dir} className="text-left text-lg font-bold">{t("guide.value.old.title")}</h3>
                        <p dir={dir} className="mb-2 text-left text-xs text-muted-foreground">{t("guide.value.old.sub")}</p>
                        <ul>
                            {OLD_STEP_IDS.map((id) => (
                                <li key={id} className="flex items-start gap-2.5 border-t border-[var(--card-border)] py-2 text-[13px]">
                                    <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-neutral-400" aria-hidden="true" />
                                    <span dir={dir} className="min-w-0 flex-1 text-left text-muted-foreground">{t(`guide.value.old.${id}`)}</span>
                                    <span dir={dir} className="shrink-0 rounded-md bg-[var(--card-bg)] px-2 py-px text-[11px] font-bold tabular-nums text-muted-foreground">
                                        {t(`guide.value.old.${id}.time`)}
                                    </span>
                                </li>
                            ))}
                        </ul>
                        <p className="mt-1 flex items-baseline justify-between gap-3 border-t-2 border-neutral-300 pt-3">
                            <span dir={dir} className="text-left text-xs text-muted-foreground">{t("guide.value.old.perOrder")}</span>
                            <span dir={dir} className="text-2xl font-extrabold tabular-nums text-[#C81E32]" data-testid="merchant-guide-value-old-minutes">
                                {t("guide.value.minutes", { count: OLD_PER_ORDER })}
                            </span>
                        </p>
                        <p className="mt-2 flex items-center gap-2 text-[13px] font-semibold text-[#C81E32]">
                            <Moon className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span dir={dir} className="flex-1 text-left">{t("guide.value.old.asleep")}</span>
                        </p>
                    </section>

                    <section className="grid content-start rounded-2xl bg-neutral-900 p-4 text-white" data-testid="merchant-guide-value-fermi">
                        <h3 dir={dir} className="text-left text-lg font-bold">{t("guide.value.fermi.title")}</h3>
                        <p dir={dir} className="mb-2 text-left text-xs text-neutral-400">{t("guide.value.fermi.sub")}</p>
                        <ul>
                            {OLD_STEP_IDS.map((id) => (
                                <li key={id} className="flex items-start gap-2.5 border-t border-white/15 py-2 text-[13px]">
                                    <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--nav-accent)]" aria-hidden="true" />
                                    <span dir={dir} className="min-w-0 flex-1 text-left font-semibold">{t(`guide.value.fermi.${id}`)}</span>
                                    <span dir={dir} className="shrink-0 rounded-md bg-white/10 px-2 py-px text-[11px] font-bold text-[var(--nav-accent)]">
                                        {t(`guide.value.how.${FERMI_HOW[id]}`)}
                                    </span>
                                </li>
                            ))}
                        </ul>
                        <p className="mt-1 flex items-baseline justify-between gap-3 border-t-2 border-white/30 pt-3">
                            <span dir={dir} className="text-left text-xs text-neutral-400">{t("guide.value.fermi.perOrder")}</span>
                            <span dir={dir} className="text-2xl font-extrabold tabular-nums text-[var(--nav-accent)]">{t("guide.value.minutes", { count: 1 })}</span>
                        </p>
                        <p
                            dir={dir}
                            className="mt-2 rounded-xl bg-[var(--nav-accent)] px-3 py-2.5 text-left text-sm font-bold text-neutral-900"
                            data-testid="merchant-guide-value-win"
                        >
                            {t("guide.value.win", { orders: day.orders })} {t("guide.value.win.day", { count: day.savedHoursPerDay })}{" "}
                            {t("guide.value.win.month", { count: day.savedHoursPerMonth })}
                        </p>
                    </section>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <button
                        type="button"
                        disabled={band === null}
                        onClick={() => {
                            if (band) onContinue(band);
                        }}
                        data-testid="merchant-guide-value-continue"
                        className="h-12 shrink-0 rounded-xl bg-[#E5243B] px-7 text-sm font-bold text-white hover:brightness-95 disabled:bg-neutral-900 disabled:text-white disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900"
                    >
                        {t("guide.value.continue")}
                    </button>
                    <p dir={dir} className="min-w-[12rem] flex-1 text-left text-xs text-muted-foreground">
                        {t("guide.value.howCounted")}
                    </p>
                </div>
            </div>
        </div>
    );
}
