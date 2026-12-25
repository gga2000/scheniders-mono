"use client";

import { useState } from "react";
import Link from "next/link";
import { Link2, Pencil, Search, Ticket, Tickets, X } from "lucide-react";
import { Switch } from "@scheniders/ui/switch";
import { useLanguage } from "@/hooks/use-language";
import { lastDay, draftFromRow, offerState, type BuilderOfferRow } from "@/lib/offers/builder-model";
import { shortDay } from "@/lib/offers/offer-dates";
import { codeLink, lineMatches, lineName, type CodeLine, type Partner } from "@/lib/offers/offer-codes";
import { cn } from "@/lib/utils";
import { WINE_SOFT } from "../offers-subpage";
import { CARD, FIELD, ICON_BTN, Pill } from "../offers-ui";
import { MoneyFigure } from "../results/money-figure";
import { OutcomeBar } from "../results/outcome-bar";
import { CopyButton } from "./copy-button";
import { useGiveFace } from "./coupon";

const CELL = "px-2.5 py-3.5 align-middle @[1120px]:px-4";
const TABS = ["all", "live", "code", "link"] as const;
type Tab = (typeof TABS)[number];
const DASH = <span className="text-muted">—</span>;
/** Keeps a button's place in a line that lacks it, so each kind stays in its own column. */
const NO_BUTTON = <span className="w-10 shrink-0" aria-hidden="true" />;
/** From this many lines on, the merchant searches instead of reading them all. */
const SEARCH_FROM = 9;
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
    onEdit: (line: CodeLine) => void;
}

/** Every code, link and batch on one line: what it gives, who it is for, what
 *  it brought, how much of it is used, and its switch. */
export function CodesTable({ lines, offers, partners, storeUrl, now, canEdit, busy, onToggle, onEdit }: Props) {
    const { t } = useLanguage();
    const faceOf = useGiveFace();
    const [tab, setTab] = useState<Tab>("all");
    const [find, setFind] = useState("");
    const tabs = TABS.map((key) => ({ key, n: lines.filter((l) => inTab(l, key)).length })).filter((x) => x.key === "all" || x.n > 0);
    const active = tabs.some((x) => x.key === tab) ? tab : "all";
    const nameOf = (line: CodeLine) => partners.find((p) => p.id === line.first.partner_id)?.name;
    const shown = lines.filter((l) => inTab(l, active) && lineMatches(l, nameOf(l), find));

    return (
        <section className={cn(CARD, "@container overflow-hidden")}>
            <div className="flex flex-wrap items-center gap-2 p-4 pl-6 pr-6" role="group" aria-label={t("offers.cd.title")}>
                {tabs.map((x) => (
                    <button
                        key={x.key}
                        type="button"
                        aria-pressed={active === x.key}
                        onClick={() => setTab(x.key)}
                        className={cn(
                            "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-bold",
                            active === x.key ? "border-foreground bg-foreground text-white dark:text-[#121212]" : "border-[var(--card-border)] text-foreground hover:border-foreground/50",
                        )}
                        data-testid={`offer-codes-tab-${x.key}`}
                    >
                        {t(`offers.cd.tab.${x.key}`)}
                        <span className="text-xs tabular-nums opacity-60">{x.n}</span>
                    </button>
                ))}
                {lines.length >= SEARCH_FROM && (
                    <span className="relative ml-auto w-64">
                        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                        <input
                            type="search"
                            value={find}
                            onChange={(e) => setFind(e.target.value)}
                            placeholder={t("offers.cd.find")}
                            aria-label={t("offers.cd.find")}
                            className={cn(FIELD, "h-10 rounded-full pl-10 pr-10 focus-visible:rounded-full! [&::-webkit-search-cancel-button]:hidden")}
                            dir="auto"
                            data-testid="offer-codes-find"
                        />
                        {find && (
                            <button type="button" onClick={() => setFind("")} aria-label={t("offers.cd.clearFind")} className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-muted hover:text-foreground">
                                <X className="h-4 w-4" aria-hidden="true" />
                            </button>
                        )}
                    </span>
                )}
            </div>
            <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm" data-testid="offer-codes-table">
                    <thead>
                        <tr className="border-y border-[var(--card-border)] text-xs text-muted">
                            <th scope="col" className={cn(CELL, "w-[24%] py-3 pl-6 @[1120px]:pl-6 text-left font-semibold")}>
                                <span className="block min-w-[160px]">{t("offers.cd.h.code")}</span>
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
                            <th scope="col" className={cn(CELL, "w-[18%] py-3 text-left font-semibold")}>
                                {t("offers.cd.h.ended")}
                            </th>
                            <th scope="col" className={cn(CELL, "py-3 text-right font-semibold")}>
                                {t("offers.cd.h.sales")}
                            </th>
                            <th scope="col" className={cn(CELL, "w-[12%] py-3 text-left font-semibold")}>
                                {t("offers.cd.h.used")}
                            </th>
                            <th aria-hidden="true" />
                        </tr>
                    </thead>
                    <tbody>
                        {shown.length === 0 && (
                            <tr>
                                <td colSpan={8} className="px-6 py-10 text-center text-sm font-semibold text-muted">
                                    {t("offers.cd.notFound")}
                                </td>
                            </tr>
                        )}
                        {shown.map((line) => {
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
                                    <td className={cn(CELL, "max-w-0 pl-6 @[1120px]:pl-6")}>
                                        <div className="flex items-center gap-3">
                                            <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-xl", line.state === "live" ? WINE_SOFT : "bg-[var(--background-soft)] text-muted")} aria-hidden="true">
                                                <Icon className="h-5 w-5" />
                                            </span>
                                            <div className="flex min-w-0 flex-col gap-0.5">
                                                {line.kind === "code" ? (
                                                    <span className="line-clamp-2 text-left font-mono text-base font-black leading-5 text-foreground [overflow-wrap:anywhere]" title={first.code}>
                                                        {first.code}
                                                    </span>
                                                ) : (
                                                    <span className="line-clamp-2 text-left text-sm font-bold leading-5 text-foreground [overflow-wrap:anywhere]" title={lineName(line)} dir="auto">
                                                        {lineName(line)}
                                                    </span>
                                                )}
                                                <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-muted">
                                                    {line.kind === "batch" && (
                                                        <span className="whitespace-nowrap" dir="auto">
                                                            {t("offers.cd.batch", { count: line.codes.length })}
                                                        </span>
                                                    )}
                                                    {partner && (
                                                        <span className="max-w-full truncate" dir="auto">
                                                            {partner.name}
                                                        </span>
                                                    )}
                                                    {line.state !== "live" && <Pill>{t(`offers.cd.s.${line.state}`)}</Pill>}
                                                </span>
                                            </div>
                                        </div>
                                    </td>
                                    <td className={CELL}>
                                        <span className="flex flex-col items-start gap-0.5">
                                            {offer ? (
                                                // Two boxes, not one line of text: «التوصيل مجاني» keeps its order.
                                                <span className="flex items-baseline gap-1.5 whitespace-nowrap text-sm font-bold text-foreground">
                                                    <span className="text-lg font-black tabular-nums">{face.figure}</span>
                                                    <span>{face.word}</span>
                                                </span>
                                            ) : (
                                                <span className="text-sm font-semibold text-muted">{t(first.kind === "code" && !first.partner_id ? "offers.cd.gone" : "offers.cd.nothing")}</span>
                                            )}
                                            {offerOff && (
                                                <Link href={`/offers/builder?offer=${offer.id}`} className="text-xs font-semibold text-[#C81E32] underline dark:text-[#F87171]">
                                                    {t("offers.cd.offOffer")}
                                                </Link>
                                            )}
                                        </span>
                                    </td>
                                    <td className={cn(CELL, "text-right text-base font-bold tabular-nums text-foreground")}>{line.kind === "batch" ? DASH : stat.visits.toLocaleString("en-US")}</td>
                                    <td className={cn(CELL, "text-right text-xl font-black tabular-nums text-foreground")}>{stat.orders.toLocaleString("en-US")}</td>
                                    <td className={CELL}>
                                        {stat.orders === 0 ? (
                                            DASH
                                        ) : (
                                            <div className="flex min-w-[72px] flex-col gap-2">
                                                <OutcomeBar counts={stat} className="h-2.5" />
                                                <span className="flex items-baseline gap-1 text-xs font-semibold text-muted">
                                                    <span className="text-sm font-bold tabular-nums text-foreground">{stat.delivered.toLocaleString("en-US")}</span>
                                                    <span>{t("offers.res.o.delivered")}</span>
                                                </span>
                                            </div>
                                        )}
                                    </td>
                                    <td className={cn(CELL, "text-right font-bold text-foreground")}>{stat.sales > 0 ? <MoneyFigure amount={stat.sales} className="text-base" /> : DASH}</td>
                                    <td className={CELL}>
                                        <div className="flex flex-col gap-1.5">
                                            <span className="whitespace-nowrap text-left text-sm font-bold tabular-nums text-foreground">
                                                {stat.used.toLocaleString("en-US")}
                                                {max !== null && <span className="font-semibold text-muted"> / {max.toLocaleString("en-US")}</span>}
                                            </span>
                                            {max !== null && (
                                                <span className="h-1.5 overflow-hidden rounded-full bg-[var(--card-border)]/60" aria-hidden="true">
                                                    <span className="block h-full rounded-full bg-[#6A2A35] dark:bg-[#F0C4CB]" style={{ width: `${Math.min(100, (stat.used / max) * 100)}%` }} />
                                                </span>
                                            )}
                                            {first.ends_at && (
                                                <span className="whitespace-nowrap text-left text-xs font-semibold text-muted" dir="auto">
                                                    {t("offers.cd.until", { day: shortDay(lastDay(first.ends_at)) })}
                                                </span>
                                            )}
                                        </div>
                                    </td>
                                    <td className="pr-6">
                                        <div className="flex items-center justify-end gap-2">
                                            {canEdit && (
                                                <button type="button" onClick={() => onEdit(line)} title={t("offers.pt.edit")} aria-label={t("offers.pt.edit")} className={ICON_BTN} data-testid="offer-code-edit">
                                                    <Pencil className="h-4 w-4" aria-hidden="true" />
                                                </button>
                                            )}
                                            {line.kind === "link" ? NO_BUTTON : <CopyButton text={() => line.codes.map((c) => c.code).join("\n")} label={t(line.kind === "batch" ? "offers.cd.copyAll" : "offers.cd.copy")} />}
                                            {line.kind === "batch" ? NO_BUTTON : <CopyButton link text={() => codeLink(storeUrl, first.code)} label={t("offers.cd.copyLink")} />}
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
