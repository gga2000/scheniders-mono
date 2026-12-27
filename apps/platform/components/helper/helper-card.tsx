"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { amountOf, formatAmount } from "@scheniders/shared";
import { ArrowUpRight, ChevronRight, ClipboardCheck, PackageSearch, Truck, Undo2, Warehouse, type LucideIcon } from "lucide-react";
import { NUMBER_FACE } from "@/components/goals/number-face";
import { HelperChangeCard } from "@/components/helper/helper-change-card";
import { useLanguage } from "@/components/providers/language-provider";
import { useStatusLabel } from "@/hooks/use-status-label";
import type { HelperCard } from "@/lib/helper/protocol";
import { OrderStatusIcon } from "@/components/orders/order-status-icon";
import { cn } from "@/lib/utils";

const BOX = "w-full overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)]";
const ROW = "flex items-center gap-3 px-3.5 py-2.5 text-sm text-foreground transition-colors hover:bg-[var(--card-border)]";

type Card<K extends HelperCard["kind"]> = Extract<HelperCard, { kind: K }>;

const day = (iso: string) => iso.slice(5).split("-").reverse().map(Number).join("/");
const span = (p: { from: string; to: string }) => (p.from === p.to ? day(p.from) : `${day(p.from)} - ${day(p.to)}`);

function NumbersCard({ card }: { card: Card<"numbers"> }) {
    const { t } = useLanguage();
    const percent = (rate: number | null) => (rate === null ? "-" : `${rate}%`);
    const rows: [label: string, now: string, then: string][] = [
        ["orders", card.now.orders.toLocaleString("en-US"), card.then.orders.toLocaleString("en-US")],
        ["delivered", card.now.delivered.toLocaleString("en-US"), card.then.delivered.toLocaleString("en-US")],
        ["rejected", card.now.rejected.toLocaleString("en-US"), card.then.rejected.toLocaleString("en-US")],
        ["rate", percent(card.now.rate), percent(card.then.rate)],
    ];
    if (card.now.revenue !== undefined && card.then.revenue !== undefined) {
        rows.push(["revenue", card.now.revenue.toLocaleString("en-US"), card.then.revenue.toLocaleString("en-US")]);
    }
    return (
        <div className={BOX}>
            <table className="w-full text-sm">
                <thead>
                    <tr className="border-b border-[var(--card-border)] text-xs text-muted">
                        <td className="px-3.5 py-2" />
                        <th scope="col" className="px-2 py-2 text-end font-semibold tabular-nums text-foreground">{span(card.period)}</th>
                        <th scope="col" className="px-3.5 py-2 text-end font-normal tabular-nums">{span(card.before)}</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map(([key, now, then]) => (
                        <tr key={key}>
                            <th scope="row" className="px-3.5 py-1.5 text-start font-normal text-muted">{t(`helper.numbers.${key}`)}</th>
                            <td className={cn("px-2 py-1.5 text-end tabular-nums text-foreground", key === "orders" ? cn(NUMBER_FACE, "text-[40px] font-extrabold leading-none") : "text-base font-bold")}>{now}</td>
                            <td className="px-3.5 py-1.5 text-end tabular-nums text-muted">{then}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
            {card.untilNow && <Foot>{t("helper.numbers.untilNow")}</Foot>}
        </div>
    );
}

function Foot({ children }: { children: ReactNode }) {
    return <p dir="auto" className="border-t border-[var(--card-border)] px-3.5 py-2 text-xs tabular-nums text-muted">{children}</p>;
}

function OrdersCard({ card, onOpenPage }: { card: Card<"orders">; onOpenPage: () => void }) {
    const { t } = useLanguage();
    const label = useStatusLabel();
    return (
        <div className={BOX}>
            {card.rows.map((order) => (
                <Link key={order.id} href={`/orders?order=${order.id}`} onClick={onOpenPage} className={ROW}>
                    <OrderStatusIcon status={order.status} className="h-4 w-4 shrink-0 text-muted" />
                    <span className="min-w-0 flex-1">
                        <span dir="auto" className="block text-left truncate font-medium">{order.customer}</span>
                        <span className="block text-xs tabular-nums text-muted">#{order.number}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted">{label(order.status)}</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
                </Link>
            ))}
            {(card.total > card.rows.length || card.atLeast) && (
                <Foot>{t("helper.orders.more", { shown: card.rows.length, total: `${card.total}${card.atLeast ? "+" : ""}` })}</Foot>
            )}
        </div>
    );
}

const WAITING_ICON: Record<Card<"waiting">["rows"][number]["what"], LucideIcon> = {
    confirm: ClipboardCheck,
    send: PackageSearch,
    late: Truck,
    returns: Undo2,
    stock: Warehouse,
};

function WaitingCard({ card, onOpenPage }: { card: Card<"waiting">; onOpenPage: () => void }) {
    const { t } = useLanguage();
    return (
        <div className={BOX}>
            {card.rows.map(({ what, count, href }) => {
                const Icon = WAITING_ICON[what];
                return (
                    <Link key={what} href={href} onClick={onOpenPage} className={cn(ROW, count === 0 && "text-muted")}>
                        <Icon className="h-4 w-4 shrink-0 text-muted" />
                        <span dir="auto" className="min-w-0 flex-1 text-left truncate">{t(`helper.waiting.${what}`)}</span>
                        <span className={cn("shrink-0 tabular-nums", count > 0 && "text-base font-bold")}>{count}</span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
                    </Link>
                );
            })}
        </div>
    );
}

function StockCard({ card, onOpenPage }: { card: Card<"stock">; onOpenPage: () => void }) {
    const { t, language } = useLanguage();
    const amount = ({ available, soldBy }: Card<"stock">["rows"][number]) =>
        soldBy ? formatAmount(amountOf(available, soldBy.step), soldBy.unit, language) : available;
    // Kept left to right inside the Arabic words, or a minus lands on the wrong side.
    const isolated = (row: Card<"stock">["rows"][number]) => `\u2066${amount(row)}\u2069`;
    return (
        <div className={BOX}>
            {card.rows.map((row, i) => (
                <Link key={i} href={row.href} onClick={onOpenPage} className={ROW}>
                    <span dir="auto" className="min-w-0 flex-1 text-left truncate font-medium">{row.name}</span>
                    <span dir="auto" className={cn("shrink-0 tabular-nums", row.low ? "font-bold text-red-600 dark:text-red-400" : "text-muted")}>
                        {t("helper.stock.left", { count: isolated(row) })}
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
                </Link>
            ))}
            {card.total > card.rows.length && <Foot>{t("helper.stock.more", { shown: card.rows.length, total: card.total })}</Foot>}
        </div>
    );
}

function PageCard({ card, onOpenPage }: { card: Card<"page">; onOpenPage: () => void }) {
    const { t, language } = useLanguage();
    return (
        <Link href={card.href} onClick={onOpenPage} className={cn(BOX, ROW)}>
            <span className="min-w-0 flex-1">
                <span dir="auto" className="block text-left text-xs text-muted">{card.title[language]}</span>
                <span dir="auto" className="block text-left font-semibold">{t("helper.page.open")}</span>
            </span>
            <ArrowUpRight className="h-4 w-4 shrink-0" />
        </Link>
    );
}

/** One card under an answer. Every figure and link comes from our server, never from the model's words. */
export function HelperCardView({ card, onOpenPage }: { card: HelperCard; onOpenPage: () => void }) {
    switch (card.kind) {
        case "numbers":
            return <NumbersCard card={card} />;
        case "orders":
            return <OrdersCard card={card} onOpenPage={onOpenPage} />;
        case "waiting":
            return <WaitingCard card={card} onOpenPage={onOpenPage} />;
        case "stock":
            return <StockCard card={card} onOpenPage={onOpenPage} />;
        case "page":
            return <PageCard card={card} onOpenPage={onOpenPage} />;
        case "change":
            return <HelperChangeCard card={card} />;
    }
}
