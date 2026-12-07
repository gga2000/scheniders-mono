"use client";

import type { ReactNode } from "react";
import { AlertTriangle, EyeOff, Pencil, Trash2 } from "lucide-react";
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

interface Props {
    testId: string;
    image?: string | null;
    title: string;
    /** The merchant's own name for it, when it has one. */
    name?: string | null;
    lines: readonly string[];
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

/** One offer on the Offers page: what it sells and when, its numbers for
 *  the last 30 days, and its switch. */
export function OfferCard({ testId, image, title, name, lines, pills, stats, profit, notes, active, canEdit, busy, onToggle, onEdit, onDelete }: Props) {
    const { t } = useLanguage();
    return (
        <article className={cn(CARD, "flex flex-col gap-3 p-4", !active && "opacity-75")} data-testid={testId}>
            <div className="flex items-start gap-3">
                <ProductThumb src={image} size={44} />
                <div className="min-w-0 flex-1">
                    <p className="text-left text-sm font-bold leading-snug text-foreground" dir="auto">
                        {title}
                    </p>
                    {name && (
                        <p className="mt-0.5 truncate text-left text-xs text-muted" dir="auto">
                            {name}
                        </p>
                    )}
                </div>
                <Switch
                    checked={active}
                    disabled={!canEdit || busy}
                    onCheckedChange={onToggle}
                    aria-label={t("offers.card.toggle")}
                    data-testid={`${testId}-switch`}
                />
            </div>

            {lines.length > 0 && (
                <ul className="flex flex-col gap-0.5">
                    {lines.map((line) => (
                        <li key={line} className="text-left text-xs text-muted" dir="auto">
                            {line}
                        </li>
                    ))}
                </ul>
            )}

            {pills && <div className="flex flex-wrap gap-1.5">{pills}</div>}

            <dl className="grid grid-cols-4 gap-2 rounded-2xl bg-[var(--card-border)]/25 px-3 py-2">
                {stats.map((s) => (
                    <div key={s.label} className="min-w-0">
                        <dt className="truncate text-[11px] text-muted" dir="auto">
                            {s.label}
                        </dt>
                        <dd className="text-sm font-bold tabular-nums text-foreground">{s.value.toLocaleString("en-US")}</dd>
                    </div>
                ))}
            </dl>

            {profit !== null && (
                <p
                    className={cn("text-left text-sm font-semibold tabular-nums", profit < 0 ? "text-[#E5243B]" : "text-[#0E9F6E]")}
                    dir="auto"
                    data-testid={`${testId}-profit`}
                >
                    {t("offers.card.profit", { amount: formatIQD(profit) })}
                </p>
            )}

            {notes.map((note) => (
                <p
                    key={note.text}
                    role="note"
                    className={cn(
                        "flex items-start gap-2 rounded-xl px-3 py-2 text-left text-xs",
                        note.tone === "warn" ? "bg-[#E5243B]/10 text-[#E5243B]" : "bg-[var(--card-border)]/40 text-foreground",
                    )}
                    dir="auto"
                >
                    {note.tone === "warn" ? (
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                        <EyeOff className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    {note.text}
                </p>
            ))}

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
        </article>
    );
}
