"use client";

import Link from "next/link";
import { Clock, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import type { PaginatedCustomer } from "@/hooks/use-paginated-customers";
import { displayScore, recencyStatus, showsTrustScore, firstDeliveryPending, FIRST_DELIVERY_DOT, daysAgoLabel, daysSince } from "@/lib/customer-reliability";
import { formatShortDate, formatTime } from "@/lib/order-format-utils";
import { formatBaghdadShortDate, formatPhoneDisplay } from "@/lib/customer-format";
import { ValuePill, RiskChip } from "@/components/customers/reliability-pill";

const baghdadYear = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Baghdad", year: "numeric" });

/** True when the date falls in this Baghdad year, so day/month alone names it. */
function sameBaghdadYear(iso: string): boolean {
    return baghdadYear.format(new Date(iso)) === baghdadYear.format(new Date());
}

/** The score ring beside the name, coloured like the Orders card's Trust ring: green safe, amber watch, rose risky. */
function ScoreRing({ score }: { score: number }) {
    const tone = score >= 70
        ? "border-emerald-500 text-emerald-700 dark:text-emerald-300"
        : score >= 40
            ? "border-amber-500 text-amber-700 dark:text-amber-300"
            : "border-rose-500 text-rose-700 dark:text-rose-300";
    return (
        <span className={cn("flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full border-2 font-mono text-[11.5px] font-bold tabular-nums", tone)}>
            {score}
        </span>
    );
}

/** A phone number in the bordered chip the Orders card gives its order id. */
function PhoneChip({ phone }: { phone: string }) {
    return (
        <span className="inline-flex h-7 items-center rounded-lg border border-(--card-border) px-2 font-mono text-[14px] font-bold tabular-nums text-foreground whitespace-nowrap">
            {formatPhoneDisplay(phone)}
        </span>
    );
}

/**
 * Left column of the wide customer card, laid out like the Orders card's first
 * column: who (name + score ring), the number(s), where they stand (value or
 * risk, and how recently they order), and when they last ordered.
 */
export function RowCardWho({ customer }: { customer: PaginatedCustomer }) {
    const { t, language } = useLanguage();
    const risk = customer.risk_level;
    const unsafe = risk === "blocked" || risk === "high";
    const pending = firstDeliveryPending(customer);
    const recency = recencyStatus(customer.last_order_date, t, language);
    const days = daysSince(customer.last_order_date);
    const rated = showsTrustScore(customer);

    return (
        <div data-row-card-area="who" className="flex w-[264px] flex-shrink-0 flex-col items-start gap-1.5">
            <div className="flex w-full min-w-0 items-center gap-2">
                {/* A real link, so a profile opens in a new tab; a plain click opens the drawer. */}
                <Link
                    href={`/customers/${encodeURIComponent(customer.phone)}`}
                    // A plain click opens the window instead; only "open in a new tab" uses the page.
                    prefetch={false}
                    onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey) { e.stopPropagation(); return; }
                        e.preventDefault();
                    }}
                    dir="auto"
                    title={customer.name}
                    className="-ml-1 min-w-0 truncate rounded px-1 text-[17px] font-bold tracking-tight text-foreground hover:bg-black/5 dark:hover:bg-white/5"
                >
                    {customer.has_name ? customer.name : <span className="inline-flex items-center gap-1.5 text-muted-foreground"><User className="h-4 w-4" />{customer.name}</span>}
                </Link>
                {rated && <ScoreRing score={displayScore(customer.trust_score)} />}
            </div>

            {customer.has_name && (
                <div className="flex items-center gap-1.5">
                    <PhoneChip phone={customer.phone} />
                    {customer.secondary_phone && <PhoneChip phone={customer.secondary_phone} />}
                </div>
            )}

            {/* Value (or the risk when shipping COD is unsafe), caution, and how recently they order */}
            <div className="flex max-w-full items-center gap-1.5">
                {unsafe ? <RiskChip risk={risk} /> : <ValuePill tier={customer.value_tier} variant="compact" />}
                {risk === "caution" && <RiskChip risk={risk} className="min-w-0" />}
                <span className="inline-flex h-[26px] flex-shrink-0 items-center gap-1.5 rounded-full bg-stone-100 px-2.5 text-xs font-bold text-stone-700 whitespace-nowrap dark:bg-white/10 dark:text-white/80">
                    <span className={cn("h-2 w-2 rounded-full", pending ? FIRST_DELIVERY_DOT : recency.dot)} aria-hidden />
                    {pending ? t("customers.card.firstDelivery") : recency.stateLabel}
                </span>
            </div>

            {/* When, the way the Orders card writes it: 13/12 and the clock (a date from an
                earlier year keeps its year), then how long ago in a pill that turns amber
                as they cool and rose once they have gone quiet. */}
            {customer.last_order_date && (
                <div className="flex items-center gap-2 text-[13px]">
                    <span className="text-muted-foreground">{t("customers.lastOrder")}</span>
                    <span className="font-semibold tabular-nums text-foreground whitespace-nowrap">
                        {sameBaghdadYear(customer.last_order_date)
                            ? <>{formatShortDate(customer.last_order_date)} <span className="font-normal text-muted-foreground">{formatTime(customer.last_order_date, language)}</span></>
                            : formatBaghdadShortDate(customer.last_order_date, language)}
                    </span>
                    {days !== null && (
                        <span className={cn(
                            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-semibold whitespace-nowrap",
                            recency.state === "dormant" ? "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-200"
                                : recency.state === "cooling" ? "bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200"
                                    : "bg-stone-100 text-stone-600 dark:bg-white/10 dark:text-white/70",
                        )}>
                            <Clock className="h-3 w-3" aria-hidden />
                            {daysAgoLabel(days, t)}
                        </span>
                    )}
                </div>
            )}
        </div>
    );
}
