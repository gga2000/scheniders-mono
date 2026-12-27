"use client";

import { useCallback, useMemo, useState } from "react";
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { Search } from "lucide-react";
import { PRICE_LIST_MAX, type PriceListKind } from "@scheniders/shared";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { matchesSearch, waitsForPrice, wholesalePrice, type PriceListDraft, type PriceListRow } from "@/lib/price-list";
import { FillPrices } from "./fill-prices";
import { KindTabs } from "./kind-tabs";
import { ListRow } from "./list-row";
import type { ListedProduct } from "./use-listed-products";

interface ListCardProps {
    kind: PriceListKind;
    onKind: (kind: PriceListKind) => void;
    draft: PriceListDraft;
    products: ReadonlyMap<string, ListedProduct>;
    canEdit: boolean;
    onChange: (next: (draft: PriceListDraft) => PriceListDraft) => void;
}

/** The shop's products: tick what goes on the list, drag it into place, and price it for wholesale. */
export function ListCard({ kind, onKind, draft, products, canEdit, onChange }: ListCardProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [search, setSearch] = useState("");
    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
    );

    const rows = useMemo(
        () =>
            draft.rows.flatMap((row) => {
                const listed = products.get(row.id);
                return listed && matchesSearch(listed.product, listed.category, search) ? [{ row, listed }] : [];
            }),
        [draft.rows, products, search],
    );
    // A product on the list that the store hides for now takes its place in the count to the limit, not on the screen.
    const on = draft.rows.filter((row) => row.on).length;
    const shownOn = draft.rows.filter((row) => row.on && products.has(row.id)).length;
    const waiting = draft.rows.filter((row) => waitsForPrice(kind, row)).length;
    const allOn = rows.length > 0 && rows.every(({ row }) => row.on);

    const changeRow = useCallback(
        (id: string, patch: Partial<PriceListRow>) => {
            onChange((current) => ({ ...current, rows: current.rows.map((row) => (row.id === id ? { ...row, ...patch } : row)) }));
        },
        [onChange],
    );
    const change = useCallback(
        (id: string, patch: Partial<PriceListRow>) => {
            if (patch.on && on >= PRICE_LIST_MAX) toast.warning(t("priceList.full", { max: PRICE_LIST_MAX }));
            else changeRow(id, patch);
        },
        [changeRow, on, t],
    );
    const tickShown = () => {
        const shown = new Set(rows.map(({ row }) => row.id));
        let room = PRICE_LIST_MAX - on;
        onChange((current) => ({
            ...current,
            rows: current.rows.map((row) => {
                if (!shown.has(row.id) || row.on === !allOn) return row;
                return allOn ? { ...row, on: false } : { ...row, on: room-- > 0 };
            }),
        }));
    };
    const fill = (percent: number) =>
        onChange((current) => ({
            ...current,
            rows: current.rows.map((row) => {
                const store = products.get(row.id)?.retail.price;
                return waitsForPrice(kind, row) && store ? { ...row, price: wholesalePrice(store, percent) } : row;
            }),
        }));
    const onDragEnd = ({ active, over }: DragEndEvent) => {
        if (!over || active.id === over.id) return;
        onChange((current) => {
            const from = current.rows.findIndex((row) => row.id === active.id);
            const to = current.rows.findIndex((row) => row.id === over.id);
            return from < 0 || to < 0 ? current : { ...current, rows: arrayMove(current.rows, from, to) };
        });
    };

    return (
        <section aria-label={t("priceList.title")} className="flex min-w-0 flex-col overflow-hidden rounded-[22px] border border-[var(--card-border)] bg-[var(--card-bg)]" data-price-list-card={kind}>
            <div className="flex items-center gap-3 px-4 pb-3 pt-4 max-md:flex-wrap">
                <KindTabs kind={kind} onKind={onKind} />
                <span className="ms-auto flex items-center gap-3 whitespace-nowrap text-[13px]">
                    <span dir={dir} className="text-muted">{t("priceList.count", { on: shownOn, all: products.size })}</span>
                    {canEdit && rows.length > 0 && (
                        <button type="button" onClick={tickShown} className="font-semibold text-foreground underline-offset-4 hover:underline">
                            {t(allOn ? "priceList.untickAll" : "priceList.tickAll")}
                        </button>
                    )}
                </span>
            </div>
            <label className="mx-4 mb-3 flex h-11 items-center gap-2.5 rounded-[13px] border border-[var(--card-border)] px-3.5 focus-within:border-[var(--ink)] dark:focus-within:border-white/60">
                <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden />
                <input
                    type="search"
                    dir={dir}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t("priceList.search")}
                    aria-label={t("priceList.search")}
                    className="min-w-0 flex-1 bg-transparent text-left text-sm text-foreground outline-none placeholder:text-[var(--foreground-muted)]"
                />
            </label>
            {canEdit && waiting > 0 && <FillPrices waiting={waiting} onFill={fill} />}
            {kind === "wholesale" && rows.length > 0 && (
                <div aria-hidden className="flex items-center gap-2 border-t border-[var(--card-border)] pb-1.5 pe-4 ps-11 pt-2.5 text-[11px] font-semibold text-muted">
                    <span className="flex-1 text-left">{t("priceList.col.product")}</span>
                    <span className="w-14 text-center">{t("priceList.col.min")}</span>
                    <span className="w-24 text-center">{t("priceList.col.price")}</span>
                </div>
            )}
            <fieldset disabled={!canEdit} className="min-w-0">
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                    <SortableContext items={rows.map(({ row }) => row.id)} strategy={verticalListSortingStrategy}>
                        <ul className="divide-y divide-[var(--card-border)] border-t border-[var(--card-border)]">
                            {rows.map(({ row, listed }) => (
                                <ListRow key={row.id} kind={kind} row={row} listed={listed} canMove={canEdit && !search.trim()} onChange={change} />
                            ))}
                        </ul>
                    </SortableContext>
                </DndContext>
            </fieldset>
            {rows.length === 0 && <p dir={dir} className="border-t border-[var(--card-border)] px-4 py-10 text-center text-sm text-muted">{t("priceList.noMatch")}</p>}
            <p dir={dir} className="mt-auto border-t border-[var(--card-border)] px-4 py-3.5 text-left text-[13px] text-muted">
                {t(canEdit ? `priceList.${kind}Note` : "priceList.viewOnly")}
            </p>
        </section>
    );
}
