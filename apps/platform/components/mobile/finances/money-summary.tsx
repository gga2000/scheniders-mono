"use client";

import { ChevronLeft, ChevronRight, CircleCheck, Hourglass, Package, Truck, type LucideIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { ChangeChip, isShownChange } from "@/components/finances/summary/change-chip";
import { COST_COLORS } from "@/components/finances/summary/colors";
import type { FinanceTab } from "@/components/finances/summary/finance-tabs";
import { formatWhole, Money } from "@/components/finances/summary/money";
import { StatementDetail } from "@/components/finances/summary/statement-detail";
import { useSummaryAlerts } from "@/components/finances/summary/summary-alerts";
import { UnpaidOrders } from "@/components/finances/summary/unpaid-orders";
import { useLedgerDate } from "@/components/finances/summary/expenses/use-ledger-date";
import { QuietLink } from "@/components/layout/quiet-link";
import { COMPUTER_FIELDS } from "@/components/mobile/shell/computer-fields";
import { BIG_DIGITS, PHONE_DISPLAY, PHONE_LOOK } from "@/components/mobile/shell/phone-look";
import { PhoneSheet } from "@/components/mobile/shell/phone-sheet";
import { ProductThumb } from "@/components/products/product-thumb";
import { useLanguage } from "@/hooks/use-language";
import { ordersDrillQuery } from "@/lib/analytics/dashboard-calculations";
import { buildStatement, changePct, productRows, profitBars, type CostLineId, type FinanceSummary } from "@/lib/finance/summary";
import { FULL_MONEY_HREF } from "@/lib/finance/full-page";
import { cn } from "@/lib/utils";
import { HillChart } from "@scheniders/ui/hill-chart";
import { MONEY_ROW, MoneyGroup, ProfitField } from "./money-parts";

const TOP_PRODUCTS = 5;
/** Fewer days than this are a number, not a hill. */
const HILL_FROM = 3;

interface MoneySummaryProps {
    summary: FinanceSummary;
    /** The period before, when a comparison is on and has loaded. */
    previous: FinanceSummary | null;
    onOpenTab: (tab: FinanceTab) => void;
}

/** The shop's money on one phone page: what was earned, where the sales went, where the money is now, and what earned it. */
export function MoneySummary({ summary, previous, onOpenTab }: MoneySummaryProps) {
    const { t, language } = useLanguage();
    const Chevron = language === "ar" ? ChevronLeft : ChevronRight;
    const statement = useMemo(() => buildStatement(summary), [summary]);
    const before = useMemo(() => (previous ? buildStatement(previous) : null), [previous]);
    const products = useMemo(() => productRows(summary).slice(0, TOP_PRODUCTS), [summary]);
    const alerts = useSummaryAlerts(summary);
    const [line, setLine] = useState<CostLineId | null>(null);
    const [unpaid, setUnpaid] = useState(false);
    const costs = statement.lines.filter((cost) => cost.amount !== 0);
    const quiet = statement.lines.filter((cost) => cost.amount === 0);
    const opened = statement.lines.find((cost) => cost.id === line);
    const { split, in_transit: road } = summary.cash;
    const change = before ? changePct(statement.netProfit, before.netProfit) : null;
    const loss = statement.netProfit < 0;
    const inThousand = statement.sales > 0 ? Math.round((statement.netProfit / statement.sales) * 1000) : null;
    const leave = (tab: FinanceTab) => { setLine(null); onOpenTab(tab); };

    return (
        <div className="space-y-7">
            <ProfitField>
                <div className="px-6 pt-6">
                    <h2 className="text-[16px] font-bold text-white/75">{t("fin.strip.net")}</h2>
                    <p data-testid="phone-money-profit" className={cn(BIG_DIGITS, "mt-1 text-[clamp(38px,14.5vw,60px)] font-bold leading-none tracking-[-0.02em]", loss ? "text-[#ff8a8f]" : "text-[#ffd29a]")}>
                        <Money value={statement.netProfit} unitClassName="text-[18px] font-bold tracking-normal text-white/70" />
                    </p>
                    {isShownChange(change) && <p className="mt-2 flex items-center gap-2 text-[14px] text-white/70 [&_span]:text-[14px]"><ChangeChip value={change} />{t("fin.strip.vsBefore")}</p>}
                    <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-white/12 pb-5 pt-3.5">
                        <div><dt className="text-[14px] text-white/70">{t("fin.strip.sales")}</dt><dd className="text-[20px] font-extrabold"><Money value={statement.sales} /></dd></div>
                        <div><dt className="text-[14px] text-white/70">{t("phone.money.delivered")}</dt><dd className="text-[20px] font-extrabold tabular-nums">{formatWhole(statement.orders)}</dd></div>
                    </dl>
                </div>
                {statement.orders > 0 ? <SalesHill summary={summary} /> : (
                    <p className="px-6 pb-7 text-[16px] leading-relaxed text-white/75">{t("fin.empty.title")}</p>
                )}
            </ProfitField>

            {alerts.length > 0 && (
                <ul className="space-y-2" data-testid="phone-money-alerts">
                    {alerts.map(({ key, icon: Icon, text, target }) => {
                        const row = "flex min-h-[64px] w-full items-center gap-3 rounded-[22px] bg-[#ffd29a]/35 p-2.5 text-start text-[15px] font-bold leading-snug text-foreground active:scale-[0.99] dark:bg-[#ffd29a]/12";
                        const inside = <><span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#ffd29a] text-[#1d1715]"><Icon className="h-5 w-5" /></span><span className="min-w-0 flex-1">{text}</span><Chevron aria-hidden="true" className="h-5 w-5 shrink-0 text-(--foreground-muted)" /></>;
                        return (
                            <li key={key}>
                                {"tab" in target
                                    ? <button type="button" onClick={() => onOpenTab(target.tab)} className={row}>{inside}</button>
                                    // The payment files are on the computer's page only.
                                    : <QuietLink href={target.href.startsWith("#") ? `${FULL_MONEY_HREF}${target.href}` : target.href} className={row}>{inside}</QuietLink>}
                            </li>
                        );
                    })}
                </ul>
            )}

            {statement.sales > 0 && (
                <MoneyGroup
                    title={t("phone.money.wentWhere")}
                    says={inThousand !== null && t(loss ? "fin.statement.lose" : "fin.statement.keep", { n: formatWhole(Math.abs(inThousand)) })}
                >
                    {costs.map((cost) => (
                        <button key={cost.id} type="button" onClick={() => setLine(cost.id)} className={cn(MONEY_ROW, "relative")} data-testid={`phone-money-${cost.id}`}>
                            <span className="min-w-0 flex-1">
                                <span className="flex items-baseline justify-between gap-3">
                                    <span className="text-[16px] font-bold">{t(`fin.line.${cost.id}`)}</span>
                                    <Money value={cost.amount} minus={cost.amount > 0} className="text-[17px] font-extrabold" />
                                </span>
                                <span className="mt-2 flex h-2 overflow-hidden rounded-full bg-foreground/[0.07]" aria-hidden="true">
                                    <span className="rounded-full" style={{ width: `${Math.min(100, Math.max(1.5, cost.share * 100))}%`, background: COST_COLORS[cost.id] }} />
                                </span>
                            </span>
                            <Chevron className="h-5 w-5 shrink-0 text-(--foreground-muted)" aria-hidden="true" />
                        </button>
                    ))}
                    {quiet.length > 0 && (
                        <button type="button" onClick={() => onOpenTab("expenses")} className={MONEY_ROW}>
                            <span className="min-w-0 flex-1">
                                <span className="block text-[16px] font-bold">{t("phone.money.addCost")}</span>
                                <span className="block text-[14px] leading-snug text-(--foreground-muted)">{t("phone.money.nothingIn", { lines: quiet.map((cost) => t(`fin.line.${cost.id}`)).join(language === "ar" ? "، " : ", ") })}</span>
                            </span>
                            <Chevron className="h-5 w-5 shrink-0 text-(--foreground-muted)" aria-hidden="true" />
                        </button>
                    )}
                </MoneyGroup>
            )}

            <MoneyGroup title={t("fin.money.title")}>
                <WhereRow icon={CircleCheck} tile="bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200" label={t("fin.money.reached")} orders={split.reached_orders} amount={split.reached} />
                <WhereRow icon={Hourglass} tile="bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-100" label={t("fin.money.unpaid")} orders={split.unpaid_orders} amount={split.unpaid} onOpen={split.unpaid_orders > 0 ? () => setUnpaid(true) : undefined} />
                <WhereRow icon={Truck} tile="bg-blue-100 text-blue-900 dark:bg-blue-400/15 dark:text-blue-100" label={t("fin.money.road")} orders={road.count} amount={road.amount} href={road.count > 0 ? `/orders?${ordersDrillQuery("in_transit", "all")}` : undefined} />
            </MoneyGroup>

            {products.length > 0 && (
                <MoneyGroup title={t("fin.products.title")}>
                    {products.map((product) => (
                        <div key={product.key} className={MONEY_ROW}>
                            <span className="relative grid h-13 w-13 shrink-0 place-items-center overflow-hidden rounded-2xl bg-foreground/[0.06] text-(--foreground-muted)">
                                {product.imageUrl ? <ProductThumb src={product.imageUrl} alt="" sizes="52px" /> : <Package className="h-6 w-6" aria-hidden="true" />}
                            </span>
                            <span className="min-w-0 flex-1">
                                <span dir="auto" className="text-page-side line-clamp-1 text-[16px] font-bold">{product.name || t("fin.products.unnamed")}</span>
                                <span className="block text-[14px] text-(--foreground-muted)">{product.missingUnits > 0 ? t("fin.products.missing", { n: formatWhole(product.missingUnits), count: product.missingUnits }) : t("fin.products.pieces", { n: formatWhole(product.units), count: product.units })}</span>
                            </span>
                            <Money value={product.profit} className={cn("text-[17px] font-extrabold", product.profit < 0 && "text-red-700 dark:text-red-300")} />
                        </div>
                    ))}
                </MoneyGroup>
            )}

            <PhoneSheet open={Boolean(opened)} onClose={() => setLine(null)} title={opened ? t(`fin.line.${opened.id}`) : ""} data-testid="phone-money-line">
                {opened && (
                    <div className={COMPUTER_FIELDS}>
                        <p className="pb-3 text-[32px] font-extrabold leading-none text-foreground"><Money value={opened.amount} minus={opened.amount > 0} /></p>
                        <div className="[&>div]:space-y-3 [&>div]:p-0 [&_p]:text-[16px] [&_span]:text-[16px] [&_a]:min-h-11 [&_a]:text-[16px] [&_button]:min-h-11 [&_button]:text-[16px]">
                            <StatementDetail line={opened} summary={summary} onOpenTab={leave} averaged={false} />
                        </div>
                    </div>
                )}
            </PhoneSheet>
            <PhoneSheet open={unpaid} onClose={() => setUnpaid(false)} title={t("fin.money.unpaid")} data-testid="phone-money-unpaid">
                <div className={cn(COMPUTER_FIELDS, "[&_ul]:border-0 [&_ul]:ps-0 [&_li]:min-h-[60px] [&_a]:text-[16px] [&_span]:text-[15px] [&_p]:text-[14px] [&_button]:min-h-11 [&_button]:text-[15px]")}>
                    <UnpaidOrders orders={summary.cash.unpaid_list} total={split.unpaid_orders} totalPrime={split.unpaid_prime} />
                </div>
            </PhoneSheet>
        </div>
    );
}

/** The period's sales as a hill, its best day in gold. */
function SalesHill({ summary }: { summary: FinanceSummary }) {
    const { t, language } = useLanguage();
    const dayName = useLedgerDate();
    // A shop's days before its first sale say nothing: the hill starts there.
    const { step, bars } = useMemo(() => {
        const first = summary.daily.findIndex((day) => day.revenue > 0);
        return profitBars(first < 0 ? [] : summary.daily.slice(Math.max(0, first - 1)));
    }, [summary.daily]);
    if (bars.length < HILL_FROM) return null;
    const month = new Intl.DateTimeFormat(language === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", { month: "short", timeZone: "UTC" });
    const points = bars.map((bar) => ({
        label: step === "month" ? month.format(new Date(`${bar.from}T00:00:00Z`)) : dayName(bar.from),
        value: Math.max(0, bar.sales),
        text: formatWhole(bar.sales),
    }));
    const best = points.reduce((top, point, index) => (point.value > points[top].value ? index : top), 0);
    return (
        <>
            <h3 className={cn(PHONE_DISPLAY, "px-6 text-[17px] font-bold")}>{t("phone.money.salesPath")}</h3>
            <HillChart points={points} label={t("phone.money.salesPath")} tone="night" highlight={best} className="h-[190px] shrink-0" />
            {/* The hill goes on under its lowest words, clear of the card's round corner. */}
            <div aria-hidden="true" className="h-2.5 shrink-0" style={{ background: PHONE_LOOK.red }} />
        </>
    );
}

interface WhereRowProps {
    icon: LucideIcon;
    tile: string;
    label: string;
    orders: number;
    amount: number;
    href?: string;
    onOpen?: () => void;
}

/** One place the money is now. */
function WhereRow({ icon: Icon, tile, label, orders, amount, href, onOpen }: WhereRowProps) {
    const { t, language } = useLanguage();
    const Chevron = language === "ar" ? ChevronLeft : ChevronRight;
    const inside = (
        <>
            <span aria-hidden="true" className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-full", tile)}><Icon className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-bold leading-snug">{label}</span>
                {orders > 0 && <span className="block text-[14px] text-(--foreground-muted)">{t("fin.money.orders", { n: formatWhole(orders), count: orders })}</span>}
            </span>
            <Money value={amount} className="text-[17px] font-extrabold" />
            {(href || onOpen) && <Chevron className="h-5 w-5 shrink-0 text-(--foreground-muted)" aria-hidden="true" />}
        </>
    );
    if (href) return <QuietLink href={href} className={MONEY_ROW}>{inside}</QuietLink>;
    if (onOpen) return <button type="button" onClick={onOpen} className={MONEY_ROW}>{inside}</button>;
    return <div className={MONEY_ROW}>{inside}</div>;
}
