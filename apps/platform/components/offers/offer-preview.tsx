"use client";

import { Check, Clock } from "lucide-react";
import { DEAL_COPY_DEFAULTS } from "@scheniders/sections/post_purchase_offer/deal-copy";
import { resolveI18n } from "@scheniders/shared";
import { useLanguage } from "@/hooks/use-language";
import { cn, formatIQD } from "@/lib/utils";
import { ProductThumb } from "./offers-ui";

interface Props {
    type: "form" | "after";
    look: "card" | "story";
    productName: string | null;
    image: string | null;
    /** What the shopper pays for it in this offer. */
    price: number | null;
    /** The store's price today, struck through next to it. */
    storePrice: number | null;
    windowMinutes: number;
    headline: string;
}

/** The offer roughly as a phone shows it: the tick box in the order form,
 *  or the after-order card / story page. Words are the store's defaults
 *  unless the merchant wrote a headline. */
export function OfferPreview({ type, look, productName, image, price, storePrice, windowMinutes, headline }: Props) {
    const { t, language } = useLanguage();
    const name = productName ?? "…";
    const priceText = price !== null ? formatIQD(price) : "…";
    const words = (key: keyof typeof DEAL_COPY_DEFAULTS) => resolveI18n(DEAL_COPY_DEFAULTS[key], language);
    const accept = words("deal_accept_label_i18n").replace("{name}", name).replace("{price}", priceText);
    const clock = `${String(windowMinutes).padStart(2, "0")}:00`;
    const story = type === "after" && look === "story";

    return (
        <div className="flex flex-col items-center gap-2" data-testid="offers-preview">
            {/* What a shopper sees: light in dark mode too. */}
            <div
                className={cn(
                    "light relative flex h-[440px] w-[232px] flex-col overflow-hidden rounded-[32px] border-[6px] border-[#121212] text-left",
                    story ? "bg-[#0B1430] text-white" : "bg-[#F4F4F2] text-[#121212]",
                )}
                dir="auto"
            >
                {type === "form" ? (
                    <div className="flex flex-1 flex-col gap-2 p-3">
                        <div className="h-24 rounded-2xl bg-[#121212]/10" />
                        <div className="h-3 w-3/4 rounded bg-[#121212]/15" />
                        <div className="h-3 w-1/2 rounded bg-[#121212]/10" />
                        <div className="mt-2 flex flex-col gap-1.5">
                            <div className="h-8 rounded-xl border border-[#121212]/15 bg-white" />
                            <div className="h-8 rounded-xl border border-[#121212]/15 bg-white" />
                        </div>
                        <div className="mt-1 flex items-center gap-2 rounded-xl border-2 border-dashed border-[#121212]/40 bg-white p-2">
                            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-md border-2 border-[#121212]/50 bg-white" aria-hidden="true" />
                            <ProductThumb src={image} size={32} />
                            <span className="min-w-0 flex-1 text-[11px] font-semibold leading-tight">
                                {t("offers.preview.tick", { name, price: priceText })}
                            </span>
                        </div>
                        <div className="mt-auto h-10 rounded-xl bg-[#121212]" />
                    </div>
                ) : story ? (
                    <div className="flex flex-1 flex-col gap-2 p-3">
                        <span className="self-start rounded-full bg-[#D4AF37] px-2 py-0.5 text-[10px] font-bold text-[#0B1430]">{words("deal_badge_i18n")}</span>
                        <p className="text-base font-extrabold leading-tight">{headline || words("deal_headline_i18n")}</p>
                        <div className="grid flex-1 place-items-center rounded-2xl bg-white/5">
                            <ProductThumb src={image} size={110} />
                        </div>
                        <div className="flex items-baseline gap-2">
                            <span className="text-lg font-extrabold text-[#D4AF37]">{priceText}</span>
                            {storePrice !== null && <span className="text-xs text-white/60 line-through">{formatIQD(storePrice)}</span>}
                        </div>
                        <span className="flex items-center gap-1 text-[10px] text-white/70">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            {t("offers.preview.left", { clock })}
                        </span>
                        <span className="rounded-xl bg-[#D4AF37] px-2 py-2 text-center text-[11px] font-bold text-[#0B1430]">{accept}</span>
                        <span className="text-center text-[10px] text-white/70">{t("offers.preview.no")}</span>
                    </div>
                ) : (
                    <div className="flex flex-1 flex-col">
                        <div className="flex flex-col items-center gap-1 p-4 opacity-50">
                            <span className="grid h-8 w-8 place-items-center rounded-full bg-[#121212] text-white">
                                <Check className="h-4 w-4" aria-hidden="true" />
                            </span>
                            <span className="text-xs font-bold">{t("offers.preview.received")}</span>
                            <div className="h-2 w-24 rounded bg-[#121212]/15" />
                            <div className="h-2 w-16 rounded bg-[#121212]/10" />
                        </div>
                        <div className="mt-auto flex flex-col gap-2 rounded-t-[22px] bg-white p-3 shadow-[0_-8px_30px_rgba(0,0,0,0.12)]">
                            <span className="self-start rounded-full bg-[#121212] px-2 py-0.5 text-[10px] font-bold text-white">{words("deal_badge_i18n")}</span>
                            <p className="text-[13px] font-extrabold leading-tight">{headline || words("deal_headline_i18n")}</p>
                            <div className="flex items-center gap-2">
                                <ProductThumb src={image} size={44} />
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-[11px] font-semibold">{name}</p>
                                    <div className="flex items-baseline gap-1.5">
                                        <span className="text-sm font-extrabold">{priceText}</span>
                                        {storePrice !== null && <span className="text-[10px] text-[#121212]/50 line-through">{formatIQD(storePrice)}</span>}
                                    </div>
                                </div>
                            </div>
                            <span className="text-[10px] text-[#121212]/60">{t("offers.preview.cod")}</span>
                            <span className="flex items-center gap-1 text-[10px] font-semibold">
                                <Clock className="h-3 w-3" aria-hidden="true" />
                                {t("offers.preview.left", { clock })}
                            </span>
                            <span className="rounded-xl bg-[#121212] px-2 py-2 text-center text-[11px] font-bold text-white">{accept}</span>
                            <span className="text-center text-[10px] text-[#121212]/60">{t("offers.preview.no")}</span>
                        </div>
                    </div>
                )}
            </div>
            <p className="max-w-[232px] text-center text-xs text-muted" dir="auto">
                {t("offers.preview.note")}
            </p>
        </div>
    );
}
