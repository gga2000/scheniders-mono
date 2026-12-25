"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Eye, Percent, Shuffle, Tag, Ticket, Truck, type LucideIcon } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import type { BuilderOfferRow } from "@/lib/offers/builder-model";
import { cleanCode, randomCode, type Give } from "@/lib/offers/offer-codes";
import { parseAmount } from "@/lib/offers/offers-view";
import { cn } from "@/lib/utils";
import { WINE_SOFT } from "../offers-subpage";
import { FIELD, ICON_BTN } from "../offers-ui";

/** A named part of a form. */
export function Part({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className="flex flex-col gap-3">
            <h3 className="text-left text-sm font-black text-foreground">{title}</h3>
            {children}
        </section>
    );
}

export function Labelled({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
    return (
        <label className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="text-left text-xs font-semibold text-muted">{label}</span>
            {children}
            {hint && (
                <span className="text-left text-xs text-muted" dir="auto">
                    {hint}
                </span>
            )}
        </label>
    );
}

/** One picture choice; the picked one is filled in and outlined. */
export function ChoiceTile({ icon: Icon, title, hint, on, onPick, testId }: { icon: LucideIcon; title: string; hint?: string; on: boolean; onPick: () => void; testId: string }) {
    return (
        <button
            type="button"
            aria-pressed={on}
            onClick={onPick}
            data-testid={testId}
            className={cn(
                "flex min-h-[84px] flex-col items-start justify-between gap-2 rounded-2xl border p-3 text-left",
                on ? cn("border-current ring-1 ring-current", WINE_SOFT) : "border-[var(--card-border)] text-foreground hover:border-[var(--ink)]/50",
            )}
        >
            <Icon className="h-5 w-5" aria-hidden="true" />
            <span className="flex flex-col">
                <span className="text-sm font-bold leading-5 text-foreground">{title}</span>
                {hint && <span className="text-xs text-muted">{hint}</span>}
            </span>
        </button>
    );
}

/** A whole number with its unit inside the box. */
export function NumberField({ value, onChange, unit, placeholder, testId }: { value: number | null; onChange: (v: number | null) => void; unit?: string; placeholder?: string; testId: string }) {
    return (
        <span className="relative block">
            <input
                inputMode="numeric"
                value={value === null ? "" : value.toLocaleString("en-US")}
                onChange={(e) => onChange(parseAmount(e.target.value))}
                placeholder={placeholder}
                className={cn(FIELD, "text-lg font-bold tabular-nums placeholder:text-sm placeholder:font-normal", unit && "pr-14")}
                data-testid={testId}
            />
            {unit && <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted">{unit}</span>}
        </span>
    );
}

/** The code box: only what a code can hold, and a dice for a random one. */
export function CodeField({ value, onChange, taken }: { value: string; onChange: (code: string) => void; taken: boolean }) {
    const { t } = useLanguage();
    return (
        <span className="flex flex-col gap-1.5">
            <span className="flex gap-2">
                <input
                    value={value}
                    onChange={(e) => onChange(cleanCode(e.target.value))}
                    placeholder="SARA10"
                    aria-label={t("offers.cd.n.code")}
                    aria-invalid={taken}
                    spellCheck={false}
                    autoComplete="off"
                    className={cn(FIELD, "font-mono text-lg font-black uppercase", taken && "border-[#E5243B]")}
                    data-testid="offer-code-input"
                />
                <button type="button" onClick={() => onChange(randomCode())} title={t("offers.cd.n.random")} aria-label={t("offers.cd.n.random")} className={cn(ICON_BTN, "h-12 w-12 rounded-2xl")}>
                    <Shuffle className="h-4 w-4" aria-hidden="true" />
                </button>
            </span>
            <span className={cn("text-left text-xs", taken ? "font-semibold text-[#C81E32] dark:text-[#F87171]" : "text-muted")} role={taken ? "alert" : undefined} dir="auto">
                {t(taken ? "offers.cd.taken" : "offers.cd.n.codeHint")}
            </span>
        </span>
    );
}

const GIVE_ICONS: Record<Give["kind"], LucideIcon> = { percent: Percent, order_amount: Tag, free_delivery: Truck, offer: Ticket, none: Eye };

/** What the shopper gets: a simple discount made on the spot, or an offer
 *  from the builder that waits for a code. */
export function GiveFields({ give, onChange, offers, allowNone }: { give: Give; onChange: (g: Give) => void; offers: readonly BuilderOfferRow[]; allowNone: boolean }) {
    const { t } = useLanguage();
    const kinds: Array<Give["kind"]> = ["percent", "order_amount", "free_delivery", "offer", ...(allowNone ? (["none"] as const) : [])];
    const pick = (kind: Give["kind"]) => {
        if (kind === give.kind) return;
        if (kind === "offer") onChange({ kind, offerId: offers[0]?.id ?? "" });
        else if (kind === "percent" || kind === "order_amount") onChange({ kind, value: kind === "percent" ? 10 : 5_000 });
        else onChange({ kind });
    };
    return (
        <div className="flex flex-col gap-3">
            <div className={cn("grid gap-2", allowNone ? "grid-cols-5" : "grid-cols-4")}>
                {kinds.map((k) => (
                    <ChoiceTile key={k} icon={GIVE_ICONS[k]} title={t(`offers.cd.n.g.${k}`)} on={give.kind === k} onPick={() => pick(k)} testId={`offer-give-${k}`} />
                ))}
            </div>
            {(give.kind === "percent" || give.kind === "order_amount") && (
                <NumberField value={give.value} onChange={(value) => onChange({ kind: give.kind, value })} unit={give.kind === "percent" ? "%" : t("offers.bo.iqd")} testId="offer-give-value" />
            )}
            {give.kind === "offer" &&
                (offers.length === 0 ? (
                    <p className="flex flex-wrap items-center gap-2 rounded-2xl bg-[var(--background-soft)] p-4 text-sm text-muted">
                        {t("offers.cd.n.noOffers")}
                        <Link href="/offers/builder" className="font-bold text-foreground underline">
                            {t("offers.cd.n.makeOffer")}
                        </Link>
                    </p>
                ) : (
                    <select aria-label={t("offers.cd.n.pickOffer")} value={give.offerId} onChange={(e) => onChange({ kind: "offer", offerId: e.target.value })} className={FIELD} data-testid="offer-give-offer">
                        {offers.map((o) => (
                            <option key={o.id} value={o.id}>
                                {o.name}
                            </option>
                        ))}
                    </select>
                ))}
        </div>
    );
}
