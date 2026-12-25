"use client";

import { useMemo, type ReactNode } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { PackageOpen, RefreshCw } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useLiveOffers } from "@/hooks/use-live-offers";
import { usePriceLists } from "@/hooks/use-price-lists";
import { useProductSalesQuery } from "@/hooks/use-product-sales-query";
import { useProductsQuery } from "@/hooks/use-products-query";
import { useTenant } from "@/hooks/use-tenant";
import { canBeListed } from "@/lib/price-list";
import { PriceListHeader } from "./price-list-header";
import { PriceListMaker } from "./price-list-maker";

const BUTTON = "inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--ink)] px-5 text-sm font-semibold text-white transition-opacity hover:opacity-90";

/** /products/price-list */
export function PriceListPage() {
    const { t } = useLanguage();
    const queryClient = useQueryClient();
    const lists = usePriceLists();
    const products = useProductsQuery();
    const sales = useProductSalesQuery();
    const offers = useLiveOffers();
    const tenant = useTenant();
    const sold = useMemo(() => new Map([...sales.sales].map(([id, s]) => [id, s.timesSold30d])), [sales.sales]);

    // The order of the rows comes from sales, so they are waited for, but never needed.
    const salesKnown = sales.loaded || sales.unavailable;
    const failed = (lists.isError || products.isError || tenant.isError || offers.isError);

    return (
        <div className="bidi-text min-h-screen p-6 md:p-8" data-testid="price-list-page">
            {lists.data && products.data && tenant.data && offers.live && salesKnown ? (
                products.data.some(canBeListed) ? (
                    <PriceListMaker lists={lists.data} products={products.data} sold={sold} live={offers.live} tenant={tenant.data} />
                ) : (
                    <>
                        <PriceListHeader />
                        <Notice icon={<PackageOpen className="h-8 w-8 text-muted" aria-hidden />} text={t("priceList.noProducts")}>
                            <Link href="/products" className={BUTTON}>{t("priceList.noProducts.go")}</Link>
                        </Notice>
                    </>
                )
            ) : (
                <>
                    <PriceListHeader />
                    {failed ? (
                        <Notice text={t("priceList.loadFailed")}>
                            <button type="button" className={BUTTON} onClick={() => void queryClient.refetchQueries({ type: "active", predicate: (query) => query.state.status === "error" })}>
                                <RefreshCw className="h-4 w-4" aria-hidden />
                                {t("priceList.retry")}
                            </button>
                        </Notice>
                    ) : (
                        <div aria-busy="true" className="mt-6 grid gap-6 xl:grid-cols-[minmax(440px,5fr)_9fr]">
                            <div className="h-[620px] animate-pulse rounded-[22px] bg-[var(--card-bg)]" />
                            <div className="h-[620px] animate-pulse rounded-[22px] bg-[#ebe3d4] dark:bg-[#26221d]" />
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

function Notice({ icon, text, children }: { icon?: ReactNode; text: string; children: ReactNode }) {
    return (
        <div className="mt-6 flex flex-col items-center gap-4 rounded-[22px] border border-[var(--card-border)] bg-[var(--card-bg)] px-6 py-16 text-center">
            {icon}
            <p dir="auto" className="text-lg font-bold text-foreground">{text}</p>
            {children}
        </div>
    );
}
