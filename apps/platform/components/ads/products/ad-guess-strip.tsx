"use client";

import { CheckCheck } from "lucide-react";
import { ProductThumb } from "@/components/offers/offers-ui";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { BUTTON_DARK } from "../page/ads-ui";
import type { AdsAndProducts } from "./use-ads-and-products";

const FACES = 4;

/** Fermi read the ads' names and their orders and has the products ready: one press names them all. */
export function AdGuessStrip({ known }: { known: AdsAndProducts }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { guesses, link, products } = known;
    if (guesses.length === 0 || link === null) return null;
    const found = products.filter((p) => guesses.some((g) => g.productId === p.id));

    return (
        <div className="mx-3 mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-stone-400/50 px-4 py-3" data-testid="ad-guesses">
            <span className="flex -space-x-2" aria-hidden="true">
                {found.slice(0, FACES).map((p) => (
                    <ProductThumb key={p.id} src={p.image_url} size={36} className="rounded-full ring-2 ring-[var(--card-bg)]" />
                ))}
            </span>
            <div className="min-w-[240px] flex-1">
                <p className="text-left text-[14px] font-semibold text-foreground" dir={dir}>{t("adsPage.guess.title", { count: found.length })}</p>
                <p className="mt-0.5 text-left text-[13px] text-muted" dir={dir}>{t("adsPage.guess.body")}</p>
            </div>
            <button
                type="button"
                disabled={known.linking}
                onClick={() => link(guesses.map((g) => ({ id: g.id, sells: "product", productId: g.productId })))}
                className={BUTTON_DARK}
                data-testid="ad-guesses-confirm"
            >
                <CheckCheck className="size-4" aria-hidden="true" />
                {t("adsPage.guess.all")}
            </button>
        </div>
    );
}
