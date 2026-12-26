"use client";

import { Package } from "lucide-react";
import { OptimizedImage } from "@scheniders/ui";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePrimeProductReturns } from "@/hooks/use-prime-returns";
import { cn, formatCount } from "@/lib/utils";

const SHOWN = 8;

/** «أي منتج يرجع أكثر» (idea n3): what went out and came back per product, and the main reason; a product far above the store's rate is marked. */
export function PrimeReturnsProducts({ storeRate }: { storeRate: number | null }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { products, isPending, isError } = usePrimeProductReturns(storeRate);
    return (
        <div data-prime-products className="flex flex-col gap-3">
            <h2 dir={dir} className="text-left text-[15px] font-bold text-foreground">
                {t("prime.products.title")}
            </h2>
            {isPending ? (
                <div className="h-40 animate-pulse rounded-2xl bg-black/[0.03] dark:bg-white/5" aria-busy="true" />
            ) : isError || products.length === 0 ? (
                <p dir={dir} className="py-6 text-left text-sm text-muted">
                    {t(isError ? "prime.page.loadFailed" : "prime.returns.empty")}
                </p>
            ) : (
                <table className="w-full text-sm">
                    <thead>
                        <tr className="text-xs text-muted">
                            <th className="pb-2 text-left font-medium">{t("prime.products.product")}</th>
                            <th className="w-[84px] pb-2 text-right font-medium max-md:hidden">{t("prime.products.finished")}</th>
                            <th className="w-[120px] pb-2 text-right font-medium">{t("prime.products.returned")}</th>
                            <th className="w-[190px] pb-2 pl-6 text-left font-medium max-md:hidden">{t("prime.products.reason")}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {products.slice(0, SHOWN).map((p) => (
                            <tr key={p.productId} data-prime-product={p.productId} data-high={p.high || undefined} className="h-[58px] border-t border-[#F0EDE7] dark:border-white/10">
                                <td className="max-md:w-full max-md:max-w-0">
                                    <span className="flex min-w-0 items-center gap-3">
                                        <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#F5F3EF] dark:bg-white/10">
                                            {p.imageUrl ? (
                                                <OptimizedImage src={p.imageUrl} alt="" width={40} height={40} className="h-full w-full object-cover" />
                                            ) : (
                                                <Package className="h-4 w-4 text-muted" aria-hidden="true" />
                                            )}
                                        </span>
                                        <b dir="auto" className="min-w-0 truncate font-semibold text-foreground">
                                            {p.name ?? "—"}
                                        </b>
                                        {p.high && <span className="shrink-0 rounded-full bg-[#FBEAE8] px-2 py-0.5 text-[11px] font-bold text-[#8F1D13] dark:bg-rose-500/15 dark:text-rose-200">{t("prime.products.high")}</span>}
                                    </span>
                                </td>
                                <td className="text-right tabular-nums text-foreground max-md:hidden">{formatCount(p.finished)}</td>
                                <td className="whitespace-nowrap text-right tabular-nums text-muted">
                                    {formatCount(p.returned)}
                                    <b className={cn("ms-2 inline-block w-[46px]", p.high ? "text-[#8F1D13] dark:text-rose-300" : "text-foreground")}>{Math.round(p.rate)}%</b>
                                </td>
                                <td dir="auto" className="max-w-0 truncate pl-6 text-left text-[13px] text-muted max-md:hidden">
                                    {p.topReason?.reason ?? "—"}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
        </div>
    );
}
