"use client";

import { useMemo, useState } from "react";
import { PackageCheck, Plus } from "lucide-react";
import { ProductSearch } from "@/components/offers/product-search";
import { supplierKey } from "@/hooks/use-draft-pos-by-supply";
import { useLanguage } from "@/hooks/use-language";
import { buyRow, COVER_DAYS, unitCosts, type BuyRow, type ComingMap, type CoverDays } from "@/lib/products/buy-plan";
import type { OrderOnTheWay } from "@/lib/products/on-the-way";
import type { PulseMap } from "@/lib/products/stock-pulse";
import type { Product } from "@/lib/supabase";
import { cn, formatCount } from "@/lib/utils";
import { DEFAULT_LEAD_TIME_DAYS } from "@/lib/utils/supply-reorder";
import type { ProductSupplier } from "@/types/product";
import { OnTheWayStrip } from "./on-the-way-strip";
import { OrderLine } from "./order-line";
import { OrderPanel } from "./order-panel";
import { StockEmpty } from "./stock-empty";

interface OrderSectionProps {
    /** What runs out, for the cover chosen here. */
    rowsFor: (cover: number) => BuyRow[];
    products: readonly Product[];
    suppliers: ReadonlyMap<string, ProductSupplier[]>;
    pulses: PulseMap;
    orders: readonly OrderOnTheWay[];
    coming: ComingMap;
    now: number;
    canSeeCost: boolean;
}

interface SupplierGroup {
    /** The supplier's name as the database compares it; empty = no supplier yet. */
    key: string;
    name: string;
    phone: string;
    leadDays: number;
    rows: BuyRow[];
}

/** What the merchant changed on the suggested list, by product id. */
interface Edits {
    pieces: Record<string, number[]>;
    costs: Record<string, number>;
    dropped: readonly string[];
    /** Added by hand: product id to the supplier's list it was added to. */
    added: Record<string, string>;
}
const NO_EDITS: Edits = { pieces: {}, costs: {}, dropped: [], added: {} };

/** Ordering from suppliers: what is on the way, what to buy from each one and how many, and the message to send. */
export function OrderSection({ rowsFor, products, suppliers, pulses, orders, coming, now, canSeeCost }: OrderSectionProps) {
    const { t } = useLanguage();
    const [cover, setCover] = useState<CoverDays>(30);
    const [picked, setPicked] = useState<string | null>(null);
    const [edits, setEdits] = useState<Edits>(NO_EDITS);
    const [adding, setAdding] = useState(false);
    // Counts the orders saved here: each one starts the panel afresh.
    const [savedOrders, setSavedOrders] = useState(0);

    const known = useMemo(() => {
        const by = new Map<string, { name: string; phone: string; leadDays: number }>();
        for (const link of [...suppliers.values()].flat()) {
            const key = supplierKey(link.supplier_name);
            const seen = by.get(key);
            if (key && !seen) by.set(key, { name: link.supplier_name.trim(), phone: link.supplier_contact ?? "", leadDays: link.lead_time_days ?? DEFAULT_LEAD_TIME_DAYS });
            else if (seen && !seen.phone) seen.phone = link.supplier_contact ?? "";
        }
        return by;
    }, [suppliers]);

    const groups = useMemo(() => {
        const by = new Map<string, SupplierGroup>();
        const put = (key: string, row: BuyRow) => {
            const group = by.get(key) ?? { key, name: "", phone: "", leadDays: DEFAULT_LEAD_TIME_DAYS, ...known.get(key), rows: [] };
            by.set(key, group);
            group.rows.push(row);
        };
        const suggested = rowsFor(cover).filter((r) => !edits.dropped.includes(r.product.id) && !(r.product.id in edits.added));
        for (const row of suggested) put(row.supplier ? supplierKey(row.supplier.supplier_name) : "", row);
        for (const [id, key] of Object.entries(edits.added)) {
            const product = products.find((p) => p.id === id);
            if (product) put(key, buyRow(product, suppliers.get(id), pulses, coming, cover));
        }
        return [...by.values()];
    }, [rowsFor, cover, edits.dropped, edits.added, known, products, suppliers, pulses, coming]);

    // Nothing runs out and nothing was added: an empty list the merchant can still fill.
    const group = groups.find((g) => g.key === picked) ?? groups[0];
    const lines = (group?.rows ?? []).map((row) => ({
        row,
        pieces: edits.pieces[row.product.id] ?? row.suggested,
        costs: unitCosts(row, edits.costs[row.product.id]),
    }));

    const add = (id: string) => {
        setEdits((e) => ({ ...e, dropped: e.dropped.filter((d) => d !== id), added: { ...e.added, [id]: group?.key ?? "" } }));
        setAdding(false);
    };
    const remove = (id: string) =>
        setEdits((e) => ({ ...e, added: Object.fromEntries(Object.entries(e.added).filter(([k]) => k !== id)), dropped: [...e.dropped, id] }));
    // Ordered: the list forgets what was changed on these products, the next read no longer lists them.
    const saved = () => {
        const done = new Set(lines.map((l) => l.row.product.id));
        const keep = <T,>(by: Record<string, T>) => Object.fromEntries(Object.entries(by).filter(([id]) => !done.has(id)));
        setEdits((e) => ({ pieces: keep(e.pieces), costs: keep(e.costs), added: keep(e.added), dropped: e.dropped }));
        setPicked(null);
        setSavedOrders((n) => n + 1);
    };

    const addButton = adding ? (
        <ProductSearch products={products} excludeIds={new Set(lines.map((l) => l.row.product.id))} onPickProduct={add} onClose={() => setAdding(false)} />
    ) : (
        <button type="button" onClick={() => setAdding(true)} className="inline-flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-foreground hover:bg-[var(--card-border)]/50" data-testid="stock-order-add">
            <Plus className="h-4 w-4" aria-hidden />
            {t("stockTab.order.add")}
        </button>
    );

    return (
        <div className="flex flex-col gap-4" data-testid="stock-order">
            <OnTheWayStrip orders={orders} now={now} />
            {!group ? (
                <>
                    <StockEmpty icon={PackageCheck} title={t("stockTab.order.emptyTitle")} body={t("stockTab.order.emptyBody")} />
                    <div>{addButton}</div>
                </>
            ) : (
                <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
                    <section className="overflow-hidden rounded-[28px] border border-[var(--card-border)] bg-[var(--card-bg)]">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--card-border)] px-6 py-4">
                            <div role="tablist" className="flex flex-wrap gap-2">
                                {groups.map((g) => (
                                    <button
                                        key={g.key}
                                        type="button"
                                        role="tab"
                                        aria-selected={g === group}
                                        onClick={() => setPicked(g.key)}
                                        className={cn(
                                            "inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-bold",
                                            g === group ? "bg-[var(--ink)] text-white dark:bg-white dark:text-[#121212]" : "border border-[var(--card-border)] text-foreground hover:border-[var(--ink)] dark:hover:border-white/50",
                                        )}
                                    >
                                        <bdi>{g.name || t("stockTab.order.noSupplier")}</bdi>
                                        <span className="tabular-nums opacity-70">{formatCount(g.rows.length)}</span>
                                    </button>
                                ))}
                            </div>
                            <div role="group" aria-label={t("stockTab.order.cover")} className="flex items-center gap-1 text-sm font-semibold">
                                <span className="mr-1 text-muted">{t("stockTab.order.cover")}</span>
                                {COVER_DAYS.map((days) => (
                                    <button
                                        key={days}
                                        type="button"
                                        aria-pressed={cover === days}
                                        onClick={() => setCover(days)}
                                        className={cn("h-9 rounded-full px-3.5", cover === days ? "bg-[#EFFF00] text-[#121212] ring-1 ring-[#121212]/15" : "text-foreground hover:bg-[var(--card-border)]/50")}
                                    >
                                        {t(`stockTab.order.cover.${days}`)}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <ul className="divide-y divide-[var(--card-border)]">
                            {lines.map(({ row, pieces, costs }) => (
                                <OrderLine
                                    key={row.product.id}
                                    row={row}
                                    pieces={pieces}
                                    costs={costs}
                                    canSeeCost={canSeeCost}
                                    onPieces={(next) => setEdits((e) => ({ ...e, pieces: { ...e.pieces, [row.product.id]: next } }))}
                                    onUnitCost={(cost) => setEdits((e) => ({ ...e, costs: { ...e.costs, [row.product.id]: cost } }))}
                                    onRemove={() => remove(row.product.id)}
                                />
                            ))}
                        </ul>
                        <div className="border-t border-[var(--card-border)] px-4 py-3">{addButton}</div>
                    </section>
                    <OrderPanel
                        key={`${group.key}-${savedOrders}`}
                        lines={lines}
                        supplierName={group.name}
                        supplierPhone={group.phone}
                        leadDays={group.leadDays}
                        knownSuppliers={[...known.values()].slice(0, 6)}
                        draftOf={(name) => orders.find((o) => o.status === "draft" && o.supplier !== null && supplierKey(o.supplier) === supplierKey(name))}
                        now={now}
                        canSeeCost={canSeeCost}
                        onSaved={saved}
                    />
                </div>
            )}
        </div>
    );
}
