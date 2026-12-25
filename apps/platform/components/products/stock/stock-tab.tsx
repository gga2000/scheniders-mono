"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Moon, PackageOpen, ShoppingCart, Warehouse } from "lucide-react";
import { PlanGate, PlanTabLock } from "@/components/plans/plan-gate";
import { ProductsTabHeader } from "@/components/products/products-tab-header";
import { useFinancialVisibility } from "@/components/providers/financial-visibility-provider";
import { RevealToggle } from "@/components/ui/reveal-toggle";
import { useLanguage } from "@/hooks/use-language";
import { useOrdersOnTheWay } from "@/hooks/use-orders-on-the-way";
import { usePermission } from "@/hooks/use-permission";
import { useProductsCrud } from "@/hooks/use-products-crud";
import { useStockExitMonths } from "@/hooks/use-stock-exits";
import { useStockPulse } from "@/hooks/use-stock-pulse";
import { useSupplierLinks } from "@/hooks/use-supplier-links";
import { PERMISSIONS } from "@/lib/permissions";
import { buyRows, COVER_DAYS } from "@/lib/products/buy-plan";
import { thisMonth } from "@/lib/products/stock-exits";
import { bestCarriers, sleepRows } from "@/lib/products/stock-pulse";
import { shelfLines, stockValue } from "@/lib/products/stock-value";
import { formatCount, formatIQD } from "@/lib/utils";
import { ExitsSection } from "./exits-section";
import { OrderSection } from "./order-section";
import { SleepSection } from "./sleep-section";
import { StockError } from "./stock-error";
import { StockFactCard, type StockPart } from "./stock-fact-card";

/** Best sellers a sleeping product can ride with as an add-on. */
const CARRIERS = 3;

const partOf = (raw: string | null): StockPart => (raw === "order" || raw === "exits" ? raw : "sleep");

/**
 * The Stock tab: what sleeps on the shelf, what to order from the suppliers,
 * and where the pieces went. Each part's one number is its own way in.
 * Members who only look see the first; the other two take products.edit.
 */
export function StockTab() {
    const { t } = useLanguage();
    const router = useRouter();
    const params = useSearchParams();
    const { can } = usePermission();
    const canEdit = can(PERMISSIONS.EDIT_PRODUCTS);
    const canSeeCost = can(PERMISSIONS.MANAGE_PRODUCTS) || can(PERMISSIONS.VIEW_FINANCIALS);
    const { revealed } = useFinancialVisibility();
    const inMoney = canSeeCost && revealed;
    const part = canEdit ? partOf(params.get("part")) : "sleep";
    const [now] = useState(() => Date.now());

    const { products, pending: productsPending } = useProductsCrud();
    const pulse = useStockPulse();
    const suppliers = useSupplierLinks();
    const onTheWay = useOrdersOnTheWay();
    const exits = useStockExitMonths(canEdit);

    const sleep = useMemo(() => {
        if (!pulse.data || productsPending) return null;
        const rows = sleepRows(products, pulse.data, now);
        const asleep = new Set(rows.map((r) => r.product.id));
        const sold = products.filter((p) => !p.is_supply && !p.is_filler);
        const pieces = sold.reduce((n, p) => n + shelfLines(p).reduce((m, l) => m + l.pieces, 0), 0);
        return {
            rows,
            ids: asleep,
            carriers: bestCarriers(products, pulse.data, asleep, CARRIERS),
            pieces: { total: pieces, asleep: rows.reduce((n, r) => n + r.pieces, 0) },
            money: { total: stockValue(sold).cost, asleep: rows.reduce((n, r) => n + (r.cost ?? 0), 0) },
        };
    }, [products, productsPending, pulse.data, now]);

    const rowsFor = useCallback(
        (cover: number) => {
            if (!sleep || !pulse.data || !suppliers.data || !onTheWay.data) return [];
            // What sleeps on the shelf is not bought again, even with its last pieces promised.
            return buyRows(products, suppliers.data, pulse.data, onTheWay.data.coming, cover).filter((r) => !sleep.ids.has(r.product.id));
        },
        [products, sleep, pulse.data, suppliers.data, onTheWay.data],
    );
    const orderReady = !!sleep && !!suppliers.data && !!onTheWay.data;
    // How many run out does not depend on how long the new pieces should last.
    const toOrder = useMemo(() => (orderReady ? rowsFor(COVER_DAYS[0]) : null), [orderReady, rowsFor]);
    const month = exits.data ? (exits.data.find((m) => m.month === thisMonth(now)) ?? { lost: 0, lostCost: null }) : null;

    const pick = (next: StockPart) => router.replace(next === "sleep" ? "/products?tab=stock" : `/products?tab=stock&part=${next}`, { scroll: false });
    const money = (iqd: number) => (inMoney ? formatIQD(iqd) : null);

    const sleepSub = () => {
        if (!sleep) return "";
        if (sleep.rows.length === 0) return t("stockTab.sleep.none");
        const products = t("stockTab.products", { count: sleep.rows.length });
        return inMoney ? t("stockTab.sleep.sub", { pieces: t("stockTab.pieces", { count: sleep.pieces.asleep }), products }) : t("stockTab.sleep.subPieces", { products });
    };
    const orderSub = () => {
        if (!toOrder) return "";
        if (toOrder.length === 0) return t("stockTab.order.none");
        const first = toOrder[0].daysLeft;
        return first === 0 ? t("stockTab.order.subToday") : t("stockTab.order.sub", { days: t("stockTab.days", { count: first }) });
    };
    const exitsSub = () => {
        if (!month) return "";
        if (month.lost === 0) return t("stockTab.exits.none");
        const cost = month.lostCost === null ? null : money(month.lostCost);
        return cost ? t("stockTab.exits.sub", { cost }) : t("stockTab.exits.subPlain");
    };

    // What each part reads, and whether some of it never came. A list on the screen stays there when only its refresh fails.
    const reads = { sleep: [pulse], order: [pulse, suppliers, onTheWay], exits: [exits] };
    const lost = (p: StockPart) => reads[p].some((q) => q.isError && !q.data);
    const ready = part === "sleep" ? sleep !== null : part === "order" ? orderReady : !!exits.data;

    const retry = () => reads[part].forEach((q) => void q.refetch());

    const body = () => {
        if (lost(part)) return <StockError onRetry={retry} />;
        if (!ready) return <div className="h-80 animate-pulse rounded-[28px] border border-[var(--card-border)] bg-[var(--card-bg)]" aria-busy />;
        if (part === "sleep" && sleep) {
            const shelf = inMoney ? sleep.money : sleep.pieces;
            return <SleepSection rows={sleep.rows} carriers={sleep.carriers} total={shelf.total} asleep={shelf.asleep} inMoney={inMoney} canEdit={canEdit} money={formatIQD} />;
        }
        if (part === "order" && pulse.data && suppliers.data && onTheWay.data) {
            return (
                // Purchase orders are a Business tool; the database refuses one from another plan.
                <PlanGate feature="stock.pro">
                    <OrderSection
                        rowsFor={rowsFor}
                        products={products}
                        suppliers={suppliers.data}
                        pulses={pulse.data}
                        orders={onTheWay.data.orders}
                        coming={onTheWay.data.coming}
                        now={now}
                        canSeeCost={canSeeCost}
                    />
                </PlanGate>
            );
        }
        return <ExitsSection months={exits.data ?? []} products={products} now={now} money={money} />;
    };

    return (
        <div className="flex flex-col gap-6" data-testid="stock-tab">
            <ProductsTabHeader icon={Warehouse} title={t("products.tabs.stock")} hint={t("stockTab.hint")}>
                {canSeeCost && <RevealToggle size={20} className="grid h-11 w-11 place-items-center rounded-xl border border-[var(--card-border)]" />}
            </ProductsTabHeader>
            <div role="tablist" aria-label={t("stockTab.parts")} className="grid gap-4 md:grid-cols-3">
                <StockFactCard
                    part="sleep"
                    icon={Moon}
                    title={t("stockTab.sleep.title")}
                    value={sleep && formatCount(inMoney ? sleep.money.asleep : sleep.pieces.asleep)}
                    unit={sleep && (inMoney ? t("common.iqd") : t("stockTab.unit.pieces", { count: sleep.pieces.asleep }))}
                    sub={sleepSub()}
                    lost={lost("sleep")}
                    active={part === "sleep"}
                    onPick={() => pick("sleep")}
                />
                {canEdit && (
                    <>
                        <StockFactCard
                            part="order"
                            icon={ShoppingCart}
                            title={t("stockTab.order.title")}
                            value={toOrder && formatCount(toOrder.length)}
                            unit={toOrder && t("stockTab.unit.products", { count: toOrder.length })}
                            sub={orderSub()}
                            lost={lost("order")}
                            active={part === "order"}
                            onPick={() => pick("order")}
                            lock={<PlanTabLock feature="stock.pro" />}
                        />
                        <StockFactCard
                            part="exits"
                            icon={PackageOpen}
                            title={t("stockTab.exits.title")}
                            value={month && formatCount(month.lost)}
                            unit={month && t("stockTab.unit.pieces", { count: month.lost })}
                            sub={exitsSub()}
                            lost={lost("exits")}
                            active={part === "exits"}
                            onPick={() => pick("exits")}
                        />
                    </>
                )}
            </div>
            <div id="stock-part" role="tabpanel">
                {body()}
            </div>
        </div>
    );
}
