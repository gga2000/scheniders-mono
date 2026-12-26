"use client";

import { Loader2, Minus, Plus } from "lucide-react";
import { useState } from "react";
import { balooDigits } from "@/app/fonts/baloo";
import { BIG_DIGITS } from "@/components/mobile/shell/phone-look";
import { PhoneNumberSheet } from "@/components/mobile/shell/phone-number-sheet";
import { PhoneSheet } from "@/components/mobile/shell/phone-sheet";
import { STOCK_REASONS } from "@/components/products/stock-reasons";
import { useLanguage } from "@/hooks/use-language";
import { useAdjustStockMutation } from "@/hooks/use-products-query";
import { toast } from "@/hooks/use-toast";
import { productWriteErrorKey } from "@/lib/product-write-error";
import { cn, formatCount } from "@/lib/utils";
import type { Product } from "@/types/product";
import { useLast } from "./editor/use-last";

const STEP = "grid h-[68px] w-[68px] shrink-0 touch-manipulation place-items-center rounded-full bg-foreground/[0.06] text-foreground active:scale-95 disabled:opacity-40 [&_svg]:h-7 [&_svg]:w-7";

interface PhoneStockSheetProps {
    /** Null: closed. */
    product: Product | null;
    onClose: () => void;
}

/** A product's count, put right while standing at the shelf: how many there are now, and why it changed. */
export function PhoneStockSheet({ product, onClose }: PhoneStockSheetProps) {
    const shown = useLast(product);
    return (
        <PhoneSheet open={product !== null} onClose={onClose} title={shown?.name ?? ""} className={balooDigits.variable} data-testid="phone-stock-sheet">
            {shown && <StockForm key={shown.id} product={shown} onClose={onClose} />}
        </PhoneSheet>
    );
}

function StockForm({ product, onClose }: { product: Product; onClose: () => void }) {
    const { t } = useLanguage();
    const adjust = useAdjustStockMutation();
    const now = product.stock_quantity;
    const reserved = product.reserved_quantity || 0;
    const [count, setCount] = useState(now);
    const [typing, setTyping] = useState(false);
    /** Null: what fits the change. More pieces came in, fewer means the count was off. */
    const [picked, setPicked] = useState<string | null>(null);
    const delta = count - now;
    const reason = picked ?? (delta > 0 ? "received" : "count");

    const save = async () => {
        try {
            await adjust.mutateAsync({ productId: product.id, delta, reason });
            toast.success(t("products.stockAdjust.success", { name: product.name }));
            onClose();
        } catch (error) {
            toast.error(t(productWriteErrorKey(error)));
        }
    };

    return (
        <>
            {/* Minus left, plus right in every language, like a number line. */}
            <div dir="ltr" className="flex items-center justify-between gap-2 px-1 pt-1">
                <button type="button" onClick={() => setCount(count - 1)} disabled={count <= 0} aria-label={t("products.stockAdjust.decrease")} className={STEP}><Minus aria-hidden="true" /></button>
                <button type="button" onClick={() => setTyping(true)} aria-label={`${t("products.stockAdjust.new")}: ${count}`} className={cn(BIG_DIGITS, "min-h-[92px] min-w-0 flex-1 truncate rounded-[24px] text-[64px] font-bold leading-none tracking-tight text-foreground active:bg-foreground/[0.05]")} data-testid="phone-stock-count">
                    {formatCount(count)}
                </button>
                <button type="button" onClick={() => setCount(count + 1)} aria-label={t("products.stockAdjust.increase")} className={STEP}><Plus aria-hidden="true" /></button>
            </div>
            <p role="status" className="min-h-6 pb-4 text-center text-[15px] font-semibold text-[var(--foreground-muted)]">
                {delta === 0 ? null : <span dir="ltr" className={cn("font-extrabold tabular-nums", delta > 0 ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300")}>{delta > 0 ? "+" : "−"}{formatCount(Math.abs(delta))}</span>}
                {delta !== 0 && reserved > 0 && " · "}
                {reserved > 0 && t("productEditor.stock.reserved", { n: formatCount(reserved) })}
            </p>
            <div role="group" aria-label={t("products.stockAdjust.reason")} className="flex flex-wrap gap-2">
                {STOCK_REASONS.map(({ value, labelKey }) => (
                    <button key={value} type="button" aria-pressed={delta !== 0 && reason === value} onClick={() => setPicked(value)} disabled={delta === 0} className={cn("min-h-11 rounded-full px-4 text-[15px] font-bold disabled:opacity-45", delta !== 0 && reason === value ? "bg-foreground text-background" : "bg-foreground/[0.06] text-foreground")}>
                        {t(labelKey)}
                    </button>
                ))}
            </div>
            <button type="button" onClick={() => void save()} disabled={delta === 0 || adjust.isPending} aria-busy={adjust.isPending} className="mt-5 flex min-h-[60px] w-full items-center justify-center gap-2.5 rounded-[22px] bg-foreground text-[19px] font-extrabold text-background active:scale-[0.99] disabled:opacity-40">
                {adjust.isPending && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}{t("productEditor.bar.save")}
            </button>
            <PhoneNumberSheet open={typing} onClose={() => setTyping(false)} title={t("products.stockAdjust.new")} value={count} unit={t("productEditor.stock.pieces")} digits={6} onDone={setCount} />
        </>
    );
}
