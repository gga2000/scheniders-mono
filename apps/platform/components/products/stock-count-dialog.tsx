"use client";

import { Fragment, useMemo, useState } from "react";
import { Search, Loader2, PackageOpen } from "lucide-react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from "@scheniders/ui/dialog";
import { cn, parseWholeNumber } from "@/lib/utils";
import { toast } from "@/hooks/use-toast";
import { useLanguage } from "@/hooks/use-language";
import { useSetCountedStockMutation } from "@/hooks/use-products-query";
import { useStockTodayQuery } from "@/hooks/use-stock-today-query";
import { productWriteErrorKey } from "@/lib/product-write-error";
import {
    asksOpenBox,
    buildCountGroups,
    countKey,
    filterCountGroups,
    type CountLine,
    type StockFigures,
    type StockPile,
} from "@/lib/products/stock-count";
import type { Product } from "@/lib/supabase";

interface StockCountDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    products: Product[];
}

const BOTH_PILES: readonly StockPile[] = ["new", "open_box"];
const NEW_ONLY: readonly StockPile[] = ["new"];

/**
 * The merchant counts the shelf and types what is there. Each entered count
 * replaces that pile in the database (the difference is logged; open box
 * nets out confirmed open-box orders), so an oversold or negative product
 * becomes sellable again with the real number rather than an invented one.
 * Products that can't be right are listed first.
 *
 * A product sold in sizes is counted size by size, one line per size under
 * the product, each written to its size (lib/products/stock-count.ts).
 *
 * Open box is a second pile only some shops keep (opened testers, opened
 * returns). A shop that keeps open box (open box left, held by confirmed
 * orders, or on open-box orders: asksOpenBox) counts new and open box on
 * every line; any other shop counts one number per line and can still add
 * the open-box column for this count, e.g. to record its first testers.
 */
export function StockCountDialog({ open, onOpenChange, products }: StockCountDialogProps) {
    const { t } = useLanguage();
    const setCounted = useSetCountedStockMutation();
    const [query, setQuery] = useState("");
    const [counts, setCounts] = useState<Record<string, string>>({});
    const [saving, setSaving] = useState(false);
    // The merchant asked for the open-box column, or typed in it: it stays for
    // this count even if a save leaves no open-box units in the shop.
    const [openBoxKept, setOpenBoxKept] = useState(false);

    const groups = useMemo(() => buildCountGroups(products), [products]);
    // Open box held by confirmed orders is not in the products' numbers; the
    // stock-today read has it. Read once per open, so the columns don't
    // change while the merchant types.
    const openBoxActivity = useStockTodayQuery(open && groups.length > 0, { live: false });
    const showOpenBox =
        openBoxKept || asksOpenBox(groups, { lines: openBoxActivity.data, failed: openBoxActivity.isError });
    const piles = showOpenBox ? BOTH_PILES : NEW_ONLY;
    const shown = useMemo(() => filterCountGroups(groups, query), [groups, query]);

    // Every typed count on a line that is still in the catalogue, searched for
    // or not. A line gone meanwhile (a size deleted, a product archived) is
    // not saved, and does not stay hidden in the save button's number.
    const entered = useMemo(
        () =>
            groups.flatMap((g) =>
                g.lines.flatMap((line) =>
                    piles.flatMap((pile) => {
                        const value = counts[countKey(line, pile)] ?? "";
                        return value.trim() === "" ? [] : [{ line, pile, value }];
                    }),
                ),
            ),
        [groups, piles, counts],
    );
    const invalid = entered.some(({ value }) => parseWholeNumber(value) === null);

    const close = () => {
        setCounts({});
        setQuery("");
        setOpenBoxKept(false);
        onOpenChange(false);
    };

    const enterCount = (key: string, pile: StockPile, value: string) => {
        if (pile === "open_box") setOpenBoxKept(true);
        setCounts((prev) => ({ ...prev, [key]: value }));
    };

    const save = async () => {
        if (entered.length === 0 || invalid) return;
        setSaving(true);
        try {
            const { saved, failed } = await setCounted.mutateAsync(
                entered.map(({ line, pile, value }) => ({
                    productId: line.productId,
                    variantId: line.variantId,
                    pile,
                    counted: parseWholeNumber(value) ?? 0,
                    // The product's history says which size was counted.
                    notes: line.variantId ? `Stock count · ${line.name}` : "Stock count",
                })),
            );
            if (failed.size > 0) {
                // Keep the counts that did not save so they can be retried.
                setCounts(
                    Object.fromEntries(
                        entered.flatMap(({ line, pile, value }) => {
                            const key = countKey(line, pile);
                            return failed.has(key) ? [[key, value]] : [];
                        }),
                    ),
                );
                toast.error(
                    t("products.count.partial", { saved, failed: failed.size }),
                    t(productWriteErrorKey(failed.values().next().value)),
                );
                return;
            }
            toast.success(t("products.count.saved", { count: saved }));
            close();
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
            <DialogContent className="md:max-w-lg" aria-describedby="stock-count-desc">
                <DialogHeader>
                    <DialogTitle>{t("products.count.title")}</DialogTitle>
                    <DialogDescription id="stock-count-desc">
                        {t(showOpenBox ? "products.count.descriptionOpenBox" : "products.count.description")}
                    </DialogDescription>
                </DialogHeader>

                <label className="relative block">
                    <span className="sr-only">{t("products.count.search")}</span>
                    <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" aria-hidden />
                    <input
                        type="search"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder={t("products.count.search")}
                        className="w-full h-11 ps-9 pe-3 rounded-xl bg-[var(--background)] border border-[var(--card-border)] text-sm text-foreground placeholder:text-[var(--foreground-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--ink)]/20"
                    />
                </label>

                <ul className="max-h-[50vh] overflow-y-auto divide-y divide-[var(--card-border)] -mx-1">
                    {shown.length === 0 && (
                        <li className="py-8 text-center text-sm text-muted">
                            {t(groups.length === 0 ? "products.count.nothing" : "products.count.empty")}
                        </li>
                    )}
                    {shown.map((group) =>
                        group.bySize ? (
                            <li key={group.productId} className="px-1 py-2.5" data-testid="count-sized-product">
                                <p className="text-sm font-medium text-foreground truncate">{group.name}</p>
                                <p className="text-xs tabular-nums text-muted">
                                    {t("products.count.bySize")} · <Figures figures={group} showOpenBox={showOpenBox} />
                                </p>
                                <ul className="mt-1.5 ms-1 ps-3 border-s-2 border-[var(--card-border)]">
                                    {group.lines.map((line) => (
                                        <li key={line.variantId ?? line.productId} className="flex items-center gap-3 py-1.5">
                                            <LineLabel line={line} showOpenBox={showOpenBox} />
                                            <CountInputs
                                                line={line}
                                                label={`${group.name} · ${line.name}`}
                                                piles={piles}
                                                counts={counts}
                                                onType={enterCount}
                                            />
                                        </li>
                                    ))}
                                </ul>
                            </li>
                        ) : (
                            <Fragment key={group.productId}>
                                {group.lines.map((line) => (
                                    <li key={line.variantId ?? line.productId} className="flex items-center gap-3 px-1 py-2.5">
                                        <LineLabel line={line} showOpenBox={showOpenBox} emphasis />
                                        <CountInputs line={line} label={line.name} piles={piles} counts={counts} onType={enterCount} />
                                    </li>
                                ))}
                            </Fragment>
                        ),
                    )}
                </ul>

                <DialogFooter className="sm:items-center">
                    {!showOpenBox && groups.length > 0 && (
                        <button
                            type="button"
                            onClick={() => setOpenBoxKept(true)}
                            title={t("products.count.openBoxHint")}
                            className="sm:me-auto inline-flex items-center justify-center gap-2 h-11 px-3 rounded-xl text-sm text-muted hover:text-foreground hover:bg-[var(--background)] transition-colors"
                        >
                            <PackageOpen className="w-4 h-4" aria-hidden />
                            {t("products.count.addOpenBox")}
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={save}
                        disabled={saving || entered.length === 0 || invalid}
                        className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-[var(--ink)] text-white text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
                    >
                        {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
                        {t("products.count.save", { count: entered.length })}
                    </button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/**
 * In stock and reserved, plus open box left where there is some (or some is
 * missing) in a shop that keeps open box, as the order picker shows it.
 */
function Figures({ figures, showOpenBox }: { figures: StockFigures; showOpenBox: boolean }) {
    const { t } = useLanguage();
    const base = t("products.count.inStock", { stock: figures.stock, reserved: figures.reserved });
    return (
        <>
            {showOpenBox && figures.openBox !== 0
                ? `${base} · ${t("products.count.openBoxLeft", { openBox: figures.openBox })}`
                : base}
        </>
    );
}

/** A line's name and numbers; a line whose stock can't be right says so in red. */
function LineLabel({ line, showOpenBox, emphasis = false }: { line: CountLine; showOpenBox: boolean; emphasis?: boolean }) {
    const { t } = useLanguage();
    return (
        <div className="min-w-0 flex-1">
            <p className={cn("text-sm text-foreground truncate", emphasis && "font-medium")}>{line.name}</p>
            <p className={cn("text-xs tabular-nums", line.needsCount ? "text-rose-700 dark:text-rose-400" : "text-muted")}>
                {line.needsCount ? <span className="font-semibold">{t("products.count.needsCount")} · </span> : null}
                <Figures figures={line} showOpenBox={showOpenBox} />
            </p>
        </div>
    );
}

interface CountInputsProps {
    line: CountLine;
    /** Names the line for screen readers: the product, and the size under a product sold in sizes. */
    label: string;
    piles: readonly StockPile[];
    counts: Record<string, string>;
    onType: (key: string, pile: StockPile, value: string) => void;
}

/** One box per pile: «العدد» alone, or «جديد» and «علبة مفتوحة» side by side. */
function CountInputs({ line, label, piles, counts, onType }: CountInputsProps) {
    const { t } = useLanguage();
    const single = piles.length === 1;
    return (
        <>
            {piles.map((pile) => {
                const key = countKey(line, pile);
                const value = counts[key] ?? "";
                const bad = value.trim() !== "" && parseWholeNumber(value) === null;
                const pileLabel = single
                    ? t("products.count.counted")
                    : t(pile === "new" ? "products.count.new" : "products.count.openBox");
                return (
                    <input
                        key={pile}
                        type="text"
                        inputMode="numeric"
                        aria-label={single ? `${pileLabel}: ${label}` : `${t("products.count.counted")} ${pileLabel}: ${label}`}
                        aria-invalid={bad}
                        value={value}
                        onChange={(e) => onType(key, pile, e.target.value)}
                        placeholder={pileLabel}
                        className={cn(
                            "w-20 h-11 px-2 rounded-xl bg-[var(--background)] border text-sm text-center tabular-nums text-foreground placeholder:text-[var(--foreground-muted)] placeholder:text-xs focus:outline-none focus:ring-2 focus:ring-[var(--ink)]/20",
                            bad ? "border-rose-500" : "border-[var(--card-border)]",
                        )}
                    />
                );
            })}
        </>
    );
}
