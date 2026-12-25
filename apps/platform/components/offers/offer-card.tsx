"use client";

import type { ReactNode } from "react";
import { AlertTriangle, EyeOff, Pencil, Trash2, TrendingUp } from "lucide-react";
import { Switch } from "@scheniders/ui/switch";
import { useLanguage } from "@/hooks/use-language";
import { cn, formatIQD } from "@/lib/utils";
import { CARD, ICON_BTN, ProductThumb } from "./offers-ui";

export interface OfferCardStat {
    label: string;
    value: number;
}

export interface OfferCardNote {
    tone: "warn" | "hidden";
    text: string;
}

/** One short fact under the title: who it shows to, how long, the last chance. */
export interface OfferCardFact {
    icon: ReactNode;
    text: string;
    /** Photos of the products the fact names (the ones that bring the offer up). */
    images?: ReadonlyArray<string | null | undefined>;
}

/** Photos shown before a fact's words. */
const FACT_PHOTOS = 3;

interface Props {
    testId: string;
    image?: string | null;
    title: string;
    /** The merchant's own name for it, when it has one. */
    name?: string | null;
    facts: readonly OfferCardFact[];
    pills?: ReactNode;
    stats: readonly OfferCardStat[];
    /** Profit after delivery, or null when this member may not see it or a cost is missing. */
    profit: number | null;
    notes: readonly OfferCardNote[];
    active: boolean;
    canEdit: boolean;
    busy: boolean;
    onToggle: (next: boolean) => void;
    onEdit: () => void;
    onDelete: () => void;
}

/** One offer on the Offers page: the product it sells as a picture, who
 *  sees it and when, its numbers for the last 30 days, and its switch. */
export function OfferCard({ testId, image, title, name, facts, pills, stats, profit, notes, active, canEdit, busy, onToggle, onEdit, onDelete }: Props) {
    const { t } = useLanguage();
    return (
        <article
            className={cn(CARD, "flex flex-col gap-3 p-4 shadow-[0_18px_40px_-34px_rgba(30,30,30,0.55)] transition-[border-color,background-color] hover:border-[var(--ink)]/40", !active && "bg-[var(--background)] shadow-none")}
            data-testid={testId}
        >
            <div className="flex items-start gap-3">
                <ProductThumb src={image} size={60} className="rounded-2xl" />
                <div className="min-w-0 flex-1">
                    <p className="line-clamp-3 text-left text-sm font-bold leading-snug text-foreground" dir="auto">
                        {title}
                    </p>
                    {name && (
                        <p className="mt-0.5 truncate text-left text-xs text-muted" dir="auto">
                            {name}
                        </p>
                    )}
                </div>
                <Switch checked={active} disabled={!canEdit || busy} onCheckedChange={onToggle} aria-label={t("offers.card.toggle")} data-testid={`${testId}-switch`} />
            </div>

            {facts.length > 0 && (
                <ul className="flex flex-col gap-1.5">
                    {facts.map((fact) => (
                        <li key={fact.text} className="flex items-center gap-2 text-xs text-muted">
                            {fact.images && fact.images.length > 0 ? (
                                <span className="flex shrink-0 items-center ps-1.5" aria-hidden="true">
                                    {fact.images.slice(0, FACT_PHOTOS).map((src, i) => (
                                        <span key={i} className="-ms-1.5 rounded-lg ring-2 ring-[var(--card-bg)]">
                                            <ProductThumb src={src} size={24} className="rounded-lg" />
                                        </span>
                                    ))}
                                </span>
                            ) : (
                                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-[var(--card-border)]/50 text-foreground [&_svg]:h-3.5 [&_svg]:w-3.5" aria-hidden="true">
                                    {fact.icon}
                                </span>
                            )}
                            <span className="line-clamp-2 min-w-0 flex-1 text-left leading-5" dir="auto">
                                {fact.text}
                            </span>
                        </li>
                    ))}
                </ul>
            )}

            {pills && <div className="flex flex-wrap gap-1.5">{pills}</div>}

            <dl className="grid grid-cols-4 divide-x divide-[var(--card-border)] rounded-2xl bg-[var(--background-soft)] py-2.5">
                {stats.map((s) => (
                    <div key={s.label} className="flex min-w-0 flex-col items-center gap-0.5 px-1">
                        <dt className="max-w-full truncate text-[11px] text-muted" dir="auto">
                            {s.label}
                        </dt>
                        <dd className="text-lg font-black leading-none tabular-nums text-foreground">{s.value.toLocaleString("en-US")}</dd>
                    </div>
                ))}
            </dl>

            {notes.map((note) => (
                <p
                    key={note.text}
                    role="note"
                    className={cn(
                        "flex items-start gap-2 rounded-xl px-3 py-2 text-left text-xs",
                        note.tone === "warn" ? "bg-[#E5243B]/10 text-[#E5243B] dark:text-red-400" : "bg-[var(--card-border)]/40 text-foreground",
                    )}
                    dir="auto"
                >
                    {note.tone === "warn" ? <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : <EyeOff className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                    {note.text}
                </p>
            ))}

            {(profit !== null || canEdit) && (
                <div className="flex items-center gap-2">
                    {profit !== null && (
                        <p
                            className={cn(
                                "inline-flex min-w-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-left text-xs font-bold tabular-nums",
                                profit < 0 ? "bg-[#E5243B]/10 text-[#E5243B] dark:text-red-400" : "bg-[#0E9F6E]/10 text-[#0E9F6E] dark:text-emerald-400",
                            )}
                            dir="auto"
                            data-testid={`${testId}-profit`}
                        >
                            <TrendingUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{t("offers.card.profit", { amount: formatIQD(profit) })}</span>
                        </p>
                    )}
                    {canEdit && <span className="flex-1" />}
                    {canEdit && (
                        <div className="flex justify-end gap-2">
                            <button type="button" onClick={onEdit} className={ICON_BTN} aria-label={t("offers.card.edit")} title={t("offers.card.edit")} data-testid={`${testId}-edit`}>
                                <Pencil className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button type="button" onClick={onDelete} className={ICON_BTN} aria-label={t("offers.card.delete")} title={t("offers.card.delete")} data-testid={`${testId}-delete`}>
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                        </div>
                    )}
                </div>
            )}
        </article>
    );
}
