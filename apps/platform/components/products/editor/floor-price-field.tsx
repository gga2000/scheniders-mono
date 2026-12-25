"use client";

import { pricePerUnit, type SoldBy } from "@scheniders/shared";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn, formatCount } from "@/lib/utils";
import { fieldBox, fieldLabel } from "./editor-card";
import { UnitPriceInput } from "./unit-price-input";

interface FloorPriceFieldProps {
    /** Sold by the kilo: every price here is one step's, read and typed as the kilo's. */
    by: SoldBy | null;
    /** 0 = not set. */
    value: number;
    price: number;
    /** 0 = unknown or not for this member. */
    cost: number;
    hasSizes: boolean;
    onChange: (value: number) => void;
}

/**
 * «آخر سعر»: how low staff may go when a customer bargains. The line under it
 * says where the staff see it, or what looks wrong with the number; nothing is
 * refused, the price is the merchant's.
 */
export function FloorPriceField({ by, value, price, cost, hasSizes, onChange }: FloorPriceFieldProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const read = (amount: number) => formatCount(by ? pricePerUnit(amount, by.step) : amount);
    const warning =
        value > 0 && price > 0 && value > price
            ? t("floor.overPrice")
            : value > 0 && cost > 0 && value < cost
              ? t("floor.underCost", { cost: read(cost) })
              : null;
    const hint = value > 0 && price > value ? t(hasSizes ? "floor.hintSizes" : "floor.hintRoom", { amount: read(price - value) }) : t("floor.hint");
    return (
        <div className="mt-3">
            <label htmlFor="product-floor-price" className={fieldLabel}>
                {t("floor.label")}
            </label>
            <div className={`${fieldBox} h-11 px-3.5`}>
                <UnitPriceInput
                    by={by}
                    id="product-floor-price"
                    value={value}
                    onChange={onChange}
                    aria-describedby="product-floor-price-hint"
                    className="min-w-0 flex-1 bg-transparent text-[16px] tabular-nums text-foreground placeholder:text-[var(--foreground-muted)] outline-none!"
                />
                <span className="shrink-0 text-[13px] text-muted">{t("products.ed.iqd")}</span>
            </div>
            <p id="product-floor-price-hint" dir={textDir} className={cn("mt-1.5 w-fit text-[13px]", warning ? "font-medium text-amber-800 dark:text-amber-200" : "text-muted")}>
                {warning ?? hint}
            </p>
        </div>
    );
}
