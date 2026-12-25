"use client";

import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui/popover";
import { cn, parseWholeNumber } from "@/lib/utils";
import { toast } from "@/hooks/use-toast";
import { useLanguage } from "@/hooks/use-language";
import { useAdjustStockMutation, useSetCountedStockMutation, productKeys } from "@/hooks/use-products-query";
import { productWriteErrorKey } from "@/lib/product-write-error";
import { stockTodayNote } from "@/lib/products/stock-count";
import type { StockLane, StockTodayItem } from "@/lib/orders/stock-today";
import {
    QUICK_ADD_STEPS,
    quickModes,
    quickPlan,
    signed,
    type QuickMode,
    type QuickPile,
} from "@/lib/orders/stock-quick-edit";

interface StockQuickEditProps {
    item: StockTodayItem;
    pile: QuickPile;
    lane: StockLane;
    /** The tile the merchant taps. */
    children: ReactNode;
}

/**
 * Tap a tile on the «مخزون اليوم» board to fix its stock there: «ضيف» adds
 * units that arrived, «عدّ الرف» sets what is on the shelf. Both write the
 * shelf (on hand) through the product page's own stock calls, so the
 * database checks products.edit and logs the change with who made it, and
 * confirmed orders keep their units (lib/orders/stock-quick-edit.ts).
 */
export function StockQuickEdit({ item, pile, lane, children }: StockQuickEditProps) {
    const { t } = useLanguage();
    const queryClient = useQueryClient();
    const adjust = useAdjustStockMutation();
    const setCounted = useSetCountedStockMutation();
    const modes = quickModes(pile);
    const [open, setOpen] = useState(false);
    const [mode, setMode] = useState<QuickMode>(modes[0]);
    const [value, setValue] = useState("");
    const [saving, setSaving] = useState(false);

    const amount = value.trim() === "" ? null : parseWholeNumber(value);
    const invalid = value.trim() !== "" && amount === null;
    const plan = amount === null ? null : quickPlan(lane, pile, mode, amount);
    const name = item.variantName ? `${item.shortName} · ${item.variantName}` : item.shortName;

    const reset = () => {
        setMode(modes[0]);
        setValue("");
    };

    const changeOpen = (next: boolean) => {
        if (saving) return;
        setOpen(next);
        if (!next) reset();
    };

    const save = async () => {
        if (!plan || saving) return;
        setSaving(true);
        const notes = stockTodayNote(item.variantName);
        try {
            if (plan.write.kind === "add") {
                await adjust.mutateAsync({
                    productId: item.productId,
                    variantId: item.variantId,
                    delta: plan.write.delta,
                    reason: "received",
                    notes,
                });
            } else {
                const { failed } = await setCounted.mutateAsync([{
                    productId: item.productId,
                    variantId: item.variantId,
                    pile,
                    counted: plan.write.counted,
                    notes,
                }]);
                const err = failed.values().next();
                if (!err.done) throw err.value;
            }
            await queryClient.invalidateQueries({ queryKey: [...productKeys.all, "stock-today"] });
            toast.success(t("orders.stockToday.edit.saved", "{name} stock saved", { name }));
            setOpen(false);
            reset();
        } catch (err) {
            toast.error(t(productWriteErrorKey(err)));
        } finally {
            setSaving(false);
        }
    };

    const hint = mode === "add"
        ? t("orders.stockToday.edit.addHint", "How many arrived?")
        : pile === "open_box"
            ? t("orders.stockToday.edit.countHintOpenBox", "How many open boxes are on the shelf now?")
            : t("orders.stockToday.edit.countHint", "How many are on the shelf now?");

    return (
        <Popover open={open} onOpenChange={changeOpen}>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    aria-label={t("orders.stockToday.edit.open", "Edit stock for {name}", { name })}
                    className={cn(
                        "block w-full text-left rounded-xl transition-shadow cursor-pointer",
                        "hover:ring-2 hover:ring-foreground/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground",
                        open && "ring-2 ring-foreground"
                    )}
                >
                    {children}
                </button>
            </PopoverTrigger>
            <PopoverContent
                align="start"
                sideOffset={8}
                className="w-72 rounded-2xl border-[var(--card-border)] bg-[var(--card-bg)] p-3 shadow-xl"
                onOpenAutoFocus={(e) => {
                    e.preventDefault();
                    (e.currentTarget as HTMLElement).querySelector<HTMLInputElement>("input")?.focus();
                }}
            >
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        void save();
                    }}
                    className="space-y-2.5"
                >
                    {modes.length > 1 && (
                        <div role="group" data-slide-pick="" className="flex rounded-xl bg-[var(--background)] p-0.5 [--pick-bg:var(--card-bg)] [--pick-radius:10px] [--pick-shadow:var(--pick-soft)]">
                            {modes.map((m) => (
                                <button
                                    key={m}
                                    type="button"
                                    onClick={() => { setMode(m); setValue(""); }}
                                    aria-pressed={mode === m}
                                    className={cn(
                                        "flex-1 rounded-[10px] py-1.5 text-xs font-medium transition-colors",
                                        mode === m ? "bg-[var(--card-bg)] text-foreground shadow-sm" : "text-[var(--foreground-muted)]"
                                    )}
                                >
                                    {m === "add" ? t("orders.stockToday.edit.add", "Add") : t("orders.stockToday.edit.count", "Count shelf")}
                                </button>
                            ))}
                        </div>
                    )}

                    <label className="block">
                        <span className="block text-xs text-[var(--foreground-muted)] mb-1">{hint}</span>
                        <div className={cn(
                            "flex items-center rounded-xl border-2 px-3",
                            invalid ? "border-red-500" : "border-foreground"
                        )}>
                            {mode === "add" && <span className="text-2xl font-bold text-[var(--foreground-muted)]" aria-hidden>+</span>}
                            <input
                                inputMode="numeric"
                                autoComplete="off"
                                value={value}
                                onChange={(e) => setValue(e.target.value)}
                                placeholder={mode === "add" ? "0" : String(lane.onHand)}
                                aria-invalid={invalid}
                                className="w-full min-w-0 bg-transparent py-1.5 text-2xl font-bold tabular-nums outline-none placeholder:text-[var(--foreground-muted)]/50"
                                dir="ltr"
                            />
                        </div>
                    </label>

                    {mode === "add" && (
                        <div className="flex gap-1.5">
                            {QUICK_ADD_STEPS.map((n) => (
                                <button
                                    key={n}
                                    type="button"
                                    onClick={() => setValue(String((amount ?? 0) + n))}
                                    className="flex-1 rounded-full border border-[var(--card-border)] py-1 text-xs font-semibold tabular-nums hover:bg-[var(--background)]"
                                    dir="ltr"
                                >
                                    +{n}
                                </button>
                            ))}
                        </div>
                    )}

                    {invalid ? (
                        <p className="text-xs text-red-600">{t("orders.stockToday.edit.invalid", "Type a whole number")}</p>
                    ) : (
                        <div className="rounded-xl bg-[var(--background)] px-3 py-2 text-xs leading-relaxed">
                            <p className="flex items-center justify-between gap-2">
                                <span className="text-[var(--foreground-muted)]">{t("orders.stockToday.edit.leftAfter", "Left becomes")}</span>
                                <span className="font-semibold tabular-nums" dir="ltr">
                                    {signed(lane.left)}
                                    {plan && (
                                        <>
                                            {" → "}
                                            <b className={plan.leftAfter < 0 ? "text-red-600" : "text-emerald-700 dark:text-emerald-400"}>{signed(plan.leftAfter)}</b>
                                        </>
                                    )}
                                </span>
                            </p>
                            <p className="flex items-center justify-between gap-2">
                                <span className="text-[var(--foreground-muted)]">{t("orders.stockToday.edit.shelfAfter", "On shelf")}</span>
                                <span className="tabular-nums" dir="ltr">
                                    {signed(lane.onHand)}
                                    {plan && ` → ${signed(plan.onHandAfter)}`}
                                </span>
                            </p>
                            {lane.reserved > 0 && (
                                <p className="text-[var(--foreground-muted)]">
                                    {t("orders.stockToday.edit.held", "Confirmed orders hold {count}", { count: lane.reserved })}
                                </p>
                            )}
                        </div>
                    )}

                    <p className="text-[11px] text-[var(--foreground-muted)]">
                        {t("orders.stockToday.edit.logged", "Saved to the product's stock history under your name.")}
                    </p>

                    <button
                        type="submit"
                        disabled={!plan || saving}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-foreground py-2 text-sm font-semibold text-background disabled:opacity-40"
                    >
                        {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                        {saving ? t("orders.stockToday.edit.saving", "Saving…") : t("orders.stockToday.edit.save", "Save")}
                    </button>
                </form>
            </PopoverContent>
        </Popover>
    );
}
