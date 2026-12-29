"use client";

import { SELL_UNITS, UNIT_STEPS, formatAmount, type PieceCheckWay, type SellUnit } from "@scheniders/shared";
import { Switch } from "@scheniders/ui/switch";
import type { ProductEditorFormData } from "@/hooks/use-product-editor";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { rescaleForUnit } from "@/lib/products/sell-unit-edit";
import { cn } from "@/lib/utils";
import { PieceCheckFields } from "./piece-check-fields";

interface SellUnitFieldsProps {
    formData: ProductEditorFormData;
    updateField: <K extends keyof ProductEditorFormData>(field: K, value: ProductEditorFormData[K]) => void;
    /** Why the unit cannot change now (sizes, or pieces held by open orders); null = free. */
    lockedReason: string | null;
    /** The product whose stickers can be printed: saved, with its check by sticker. */
    stickersFor?: string;
}

const chip = (on: boolean) =>
    cn(
        "inline-flex h-8 items-center rounded-full border px-3 text-[13px] max-md:h-11 max-md:px-4 max-md:text-[15px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        on
            ? "border-foreground bg-foreground text-background"
            : "border-[var(--card-border)] bg-[var(--card-bg)] text-foreground/80 hover:border-foreground/40",
    );

/**
 * «تنباع بـ»: by the piece (every product so far), or by the kilo, metre or
 * litre with the smallest amount the shop sells (many-item board, idea 18).
 * Picking one keeps the kilo price and the kilos on the shelf as typed;
 * the stored numbers are whole steps (lib/products/sell-unit-edit.ts). By the
 * piece, a phone or device can also ask for each piece's serial number, and
 * its buyer can check by that number that it came from the shop.
 */
export function SellUnitFields({ formData, updateField, lockedReason, stickersFor }: SellUnitFieldsProps) {
    const { t, language } = useLanguage();
    const textDir = useTextDir();
    const lang = language === "ar" ? "ar" : "en";
    const unit = formData.sell_unit;
    const step = formData.unit_step;

    const pick = (nextUnit: SellUnit | null, nextStep: number | null) => {
        const scaled = rescaleForUnit(formData, { unit, step }, { unit: nextUnit, step: nextStep });
        updateField("sell_unit", nextUnit);
        updateField("unit_step", nextUnit ? nextStep : null);
        for (const key of Object.keys(scaled) as (keyof typeof scaled)[]) {
            if (scaled[key] !== formData[key]) updateField(key, scaled[key]);
        }
    };

    // The check reads the serial number: neither switch can say yes to a check without one.
    const trackSerials = (next: boolean) => {
        updateField("track_serials", next);
        if (!next) updateField("check_by", null);
    };
    const setCheck = (next: PieceCheckWay | null) => {
        updateField("check_by", next);
        if (next) updateField("track_serials", true);
    };

    return (
        <div className="mt-3 rounded-xl bg-[var(--background)] p-3.5" data-testid="sell-unit-fields">
            <div className="flex flex-wrap items-center gap-2">
                <span dir={textDir} className="text-[13px] font-semibold text-foreground max-md:text-[16px]">{t("sellUnit.soldBy")}</span>
                <button type="button" className={chip(!unit)} disabled={!!lockedReason} aria-pressed={!unit} onClick={() => pick(null, null)}>
                    {t("sellUnit.piece")}
                </button>
                {SELL_UNITS.map((u) => (
                    <button key={u} type="button" className={chip(unit === u)} disabled={!!lockedReason} aria-pressed={unit === u} onClick={() => pick(u, step ?? 0.25)}>
                        {t(`sellUnit.${u}`)}
                    </button>
                ))}
            </div>
            {unit && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <span dir={textDir} className="text-[13px] font-semibold text-foreground max-md:text-[16px]">{t("sellUnit.step")}</span>
                    {UNIT_STEPS.map((s) => (
                        <button key={s} type="button" className={chip(step === s)} disabled={!!lockedReason} aria-pressed={step === s} onClick={() => pick(unit, s)}>
                            {formatAmount(s, unit, lang)}
                        </button>
                    ))}
                </div>
            )}
            <p dir={textDir} className="mt-2 text-left text-xs text-muted">
                {lockedReason ?? (unit ? t("sellUnit.hint", { step: formatAmount(step ?? 1, unit, lang), unit: t(`sellUnit.${unit}`) }) : t("sellUnit.pieceHint"))}
            </p>
            {!unit && (
                <>
                    <div className="mt-3 flex items-start justify-between gap-3 border-t border-[var(--card-border)] pt-3">
                        <label htmlFor="product-track-serials" dir={textDir} className="min-w-0 cursor-pointer text-left">
                            <span className="block text-[13px] font-semibold text-foreground max-md:text-[16px]">{t("serials.track")}</span>
                            <span className="mt-0.5 block text-xs text-muted">{t("serials.trackHint")}</span>
                        </label>
                        <Switch id="product-track-serials" checked={formData.track_serials} onCheckedChange={trackSerials} />
                    </div>
                    <PieceCheckFields value={formData.check_by} onChange={setCheck} stickersFor={stickersFor} productName={formData.name} />
                </>
            )}
        </div>
    );
}
