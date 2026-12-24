"use client";

import { useState } from "react";
import { Link2, Ticket, Tickets, Trash2 } from "lucide-react";
import { Switch } from "@scheniders/ui/switch";
import { useLanguage } from "@/hooks/use-language";
import { lastDay, draftFromRow, offerState, type BuilderOfferRow } from "@/lib/offers/builder-model";
import { shortDay } from "@/lib/offers/offer-dates";
import { codeLink, type CodeLine, type Partner } from "@/lib/offers/offer-codes";
import { cn } from "@/lib/utils";
import { CARD, ICON_BTN, Pill } from "../offers-ui";
import { MoneyFigure } from "../results/money-figure";
import { OutcomeBar } from "../results/outcome-bar";
import { CopyButton } from "./copy-button";
import { useGiveFace } from "./coupon";

const CELL = "px-4 py-3.5 align-middle";
const TABS = ["all", "live", "code", "link"] as const;
type Tab = (typeof TABS)[number];
const KIND_ICON = { code: Ticket, link: Link2, batch: Tickets } as const;
const inTab = (line: CodeLine, tab: Tab): boolean => tab === "all" || (tab === "live" ? line.state === "live" : tab === "link" ? line.kind === "link" : line.kind !== "link");

interface Props {
    lines: readonly CodeLine[];
    offers: readonly BuilderOfferRow[];
    partners: readonly Partner[];
    storeUrl: string;
    now: number;
    canEdit: boolean;
    busy: boolean;
    onToggle: (line: CodeLine, active: boolean) => void;
    onDelete: (line: CodeLine) => void;
}

/** Every code, link and batch on one line: what it gives, who it is for, what
 *  it brought, how much of it is used, and its switch. */
export function CodesTable({ lines, offers, partners, storeUrl, now, canEdit, busy, onToggle, onDelete }: Props) {
    const { t } = useLanguage();
    const faceOf = useGiveFace();
    const [tab, setTab] = useState<Tab>("all");
    const tabs = TABS.map((key) => ({ key, n: lines.filter((l) => inTab(l, key)).length })).filter((x) => x.key === "all" || x.n > 0);
    const active = tabs.some((x) => x.key === tab) ? tab : "all";

    return (
        <section className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2" role="group" aria-label={t("offers.cd.title")}>
                {tabs.map((x) => (
                    <button
                        key={x.key}
                        type="button"
                        aria-pressed={active === x.key}
                        onClick={() => setTab(x.key)}
                        className={cn(
                            "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-bold",
                            active === x.key ? "border-[var(--ink)] bg-[var(--ink)] text-white dark:border-[#EFFF00] dark:bg-[#EFFF00] dark:text-[#121212]" : "border-[var(--card-border)] bg-[var(--card-bg)] text-foreground hover:border-[var(--ink)]/50",
                        )}
                        data-testid={`offer-codes-tab-${x.key}`}
                    >
                        {t(`offers.cd.tab.${x.key}`)}
                        <span className="text-xs tabular-nums opacity-60">{x.n}</span>
                    </button>
                ))}
            </div>
            <div className={cn(CARD, "overflow-x-auto")}>
                <table className="w-full min-w-[1080px] border-collapse text-sm" data-testid="offer-codes-table">
                    <thead>
                        <tr className="border-b border-[var(--card-border)] text-xs text-muted">
                            <th scope="col" className={cn(CELL, "w-[26%] py-3 pl-6 text-left font-semibold")}>
                                {t("offers.cd.h.code")}
                            </th>
                            <th scope="col" className={cn(CELL, "py-3 text-left font-semibold")}>
                                {t("offers.cd.h.gives")}
                            </th>
                            <th scope="col" className={cn(CELL, "py-3 text-right font-semibold")}>
                                {t("offers.cd.h.visits")}
                            </th>
                            <th scope="col" className={cn(CELL, "py-3 text-right font-semibold")}>
                                {t("offers.cd.h.orders")}
                            </th>
                            <th scope="col" className={cn(CELL, "w-[14%] py-3 text-left font-semibold")}>
                                {t("offers.cd.h.ended")}
                            </th>
                            <th scope="col" className={cn(CELL, "py-3 text-right font-semibold")}>
                                {t("offers.cd.h.sales")}
                            </th>
                            <th scope="col" className={cn(CELL, "w-[13%] py-3 text-left font-semibold")}>
                                {t("offers.cd.h.used")}
                            </th>
                            <th className="w-[168px]" aria-hidden="true" />
                        </tr>
                    </thead>
                    <tbody>
                        {lines
                            .filter((l) => inTab(l, active))
                            .map((line) => {
                                const { first, stat } = line;
                                const Icon = KIND_ICON[line.kind];
                                const offer = offers.find((o) => o.id === first.offer_id);
                                const partner = partners.find((p) => p.id === first.partner_id);
                                const face = faceOf(offer ? draftFromRow(offer) : null);
                                const offerOff = offer && line.state === "live" && offerState(offer, now) !== "live";
                                const max = line.kind === "batch" ? line.codes.length : first.max_uses;
                                const on = line.codes.some((c) => c.is_active);
                                return (
                                    <tr key={line.key} className="border-b border-[var(--card-border)] last:border-0" data-testid={`offer-code-row-${first.code}`}>
                                        <td className={cn(CELL, "pl-6")}>
                                            <div className="flex items-center gap-3">
                                                <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-xl", line.state === "live" ? "bg-[#EFFF00] text-[#121212]" : "bg-[var(--background-soft)] text-muted")} aria-hidden="true">
                                                    <Icon className="h-5 w-5" />
                                                </span>
                                                <div className="flex min-w-0 flex-col gap-0.5">
                                                    {line.kind === "code" ? (
                                                        <span className="truncate text-left font-mono text-base font-black text-foreground">{first.code}</span>
                                                    ) : (
                                                        <span className="truncate text-left text-sm font-bold text-foreground" dir="auto">
                                                            {first.label ?? first.code}
                                                        </span>
                                                    )}
                                                    <span className="flex items-center gap-2 text-xs font-semibold text-muted">
                                                        {line.kind === "batch" && <span dir="auto">{t("offers.cd.batch", { count: line.codes.length })}</span>}
                                                        {partner && <span dir="auto">{partner.name}</span>}
                                                        {line.state !== "live" && <Pill>{t(`offers.cd.s.${line.state}`)}</Pill>}
                                                    </span>
                                                </div>
                                            </div>
                                        </td>
                                        <td className={CELL}>
                                            <span className="flex flex-col items-start gap-0.5">
                                                {offer ? (
                                                    <span className="whitespace-nowrap text-sm font-bold text-foreground">
                                                        <span className="text-lg font-black tabular-nums">{face.figure}</span> {face.word}
                                                    </span>
                                                ) : (
                                                    <span className="text-sm font-semibold text-muted">{t(first.kind === "code" && !partner ? "offers.cd.gone" : "offers.cd.nothing")}</span>
                                                )}
                                                {offerOff && <span className="text-xs font-semibold text-[#C81E32] dark:text-[#F87171]">{t("offers.cd.offOffer")}</span>}
                                            </span>
                                        </td>
                                        <td className={cn(CELL, "text-right text-base font-bold tabular-nums text-foreground")}>{stat.visits.toLocaleString("en-US")}</td>
                                        <td className={cn(CELL, "text-right text-xl font-black tabular-nums text-foreground")}>{stat.orders.toLocaleString("en-US")}</td>
                                        <td className={CELL}>{stat.orders > 0 && <OutcomeBar counts={stat} />}</td>
                                        <td className={cn(CELL, "text-right font-bold text-foreground")}>{stat.sales > 0 ? <MoneyFigure amount={stat.sales} className="text-base" /> : <span className="text-muted">—</span>}</td>
                                        <td className={CELL}>
                                            <div className="flex flex-col gap-1.5">
                                                <span className="text-left text-sm font-bold tabular-nums text-foreground">
                                                    {stat.used.toLocaleString("en-US")}
                                                    {max !== null && <span className="font-semibold text-muted"> / {max.toLocaleString("en-US")}</span>}
                                                </span>
                                                {max !== null && (
                                                    <span className="h-1.5 overflow-hidden rounded-full bg-[var(--card-border)]/60" aria-hidden="true">
                                                        <span className="block h-full rounded-full bg-[var(--ink)] dark:bg-[#EFFF00]" style={{ width: `${Math.min(100, (stat.used / max) * 100)}%` }} />
                                                    </span>
                                                )}
                                                {first.ends_at && (
                                                    <span className="text-left text-xs font-semibold text-muted" dir="auto">
                                                        {t("offers.cd.until", { day: shortDay(lastDay(first.ends_at)) })}
                                                    </span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="pr-6">
                                            <div className="flex items-center justify-end gap-2">
                                                {line.kind !== "link" && (
                                                    <CopyButton text={() => line.codes.map((c) => c.code).join("\n")} label={t(line.kind === "batch" ? "offers.cd.copyAll" : "offers.cd.copy")} />
                                                )}
                                                {line.kind !== "batch" && <CopyButton link text={() => codeLink(storeUrl, first.code)} label={t("offers.cd.copyLink")} />}
                                                {canEdit && stat.orders === 0 && stat.used === 0 && (
                                                    <button type="button" onClick={() => onDelete(line)} disabled={busy} title={t("offers.cd.delete")} aria-label={t("offers.cd.delete")} className={ICON_BTN} data-testid="offer-code-delete">
                                                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                                                    </button>
                                                )}
                                                {canEdit && <Switch checked={on} disabled={busy} onCheckedChange={(v) => onToggle(line, v)} aria-label={t("offers.cd.run")} data-testid="offer-code-switch" />}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                    </tbody>
                </table>
            </div>
        </section>
    );
}
