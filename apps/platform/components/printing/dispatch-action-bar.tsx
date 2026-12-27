"use client";

import { ClipboardList, PackageCheck, Printer, RefreshCw, Truck } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import type { PrimeRunMoney } from "@/lib/prime/desk-state";

const amountFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

interface DispatchActionBarProps {
    selectedCount: number;
    shipping: boolean;
    /** The run goes to Prime through the API instead of the Excel file. */
    primeLinked: boolean;
    /** False for a shop with its own driver or another company: the run is the labels PDF alone. */
    withPrime: boolean;
    /** Opens the ship dialog: labels PDF (+ Prime hand-off), then in transit. */
    onShip: () => void;
    /** Labels straight to the printer; no order moves. */
    onPrint: () => void;
    /** With the Prime link: the ticked run's cash, Prime's fees and what reaches the store. */
    primeMoney?: PrimeRunMoney;
    /** While the run is handed to Prime: parcels answered so far of the run. */
    primeProgress?: { done: number; total: number; retry?: { attempt: number; of: number } } | null;
    /** Opens the pull list of the ticked orders. */
    onPullList?: () => void;
    /** Opens the packing station. */
    onPack?: () => void;
    /** Ticked orders already checked at the packing station; with some but not all packed, a second button ships only those. */
    packedCount?: number;
    onShipPacked?: () => void;
}

/**
 * The run's actions, pinned under the queue: one button ships the run (its
 * files, after the checks in the ship dialog) and a quiet print icon prints the
 * labels without shipping anything.
 */
export function DispatchActionBar({ selectedCount, shipping, primeLinked, withPrime, onShip, onPrint, primeMoney, primeProgress, onPullList, onPack, packedCount = 0, onShipPacked }: DispatchActionBarProps) {
    const { t } = useLanguage();
    const none = selectedCount === 0;
    const handing = shipping && primeProgress && primeProgress.total > 0 ? primeProgress : null;

    return (
        <div className="sticky bottom-4 z-30 flex flex-wrap whitespace-nowrap items-center gap-2 overflow-hidden rounded-2xl bg-[var(--ink)] px-3 py-2.5 text-white shadow-[0_18px_40px_-16px_rgba(0,0,0,0.45)] dark:border dark:border-white/15 dark:bg-[#2d2c29]">
            <bdi className="px-2 text-sm font-semibold">{t("printing.selectedCount", { count: selectedCount })}</bdi>
            {primeLinked && primeMoney && !none && (
                <div data-prime-money className="flex items-center gap-3 border-l border-white/15 pl-3 text-xs min-[1400px]:gap-4 min-[1400px]:pl-4">
                    <span className="flex flex-col leading-tight">
                        <span className="text-white/60">{t("printing.prime.collect")}</span>
                        <b className="font-mono text-sm tabular-nums">{amountFormat.format(primeMoney.collect)}</b>
                    </span>
                    <span className="flex flex-col leading-tight" title={primeMoney.unpriced > 0 ? t("printing.prime.unpriced", { count: primeMoney.unpriced }) : undefined}>
                        <span className="text-white/60">{t("printing.prime.fee")}</span>
                        <b className="font-mono text-sm tabular-nums text-[#F7B4AC]">
                            −{amountFormat.format(primeMoney.fees)}
                            {primeMoney.unpriced > 0 && <span className="text-white/50"> +?</span>}
                        </b>
                    </span>
                    <span className="flex flex-col leading-tight">
                        <span className="text-white/60">{t("printing.prime.net")}</span>
                        <b className="font-mono text-sm tabular-nums text-[#9BE1BC]">{amountFormat.format(primeMoney.net)}</b>
                    </span>
                </div>
            )}
            <span className="flex-1" />
            {/* On a computer the buttons stay together: with no room beside the money they take a second line, whole. */}
            <div className="contents md:ml-auto md:flex md:flex-wrap md:items-center md:justify-end md:gap-2">
                {onPullList && (
                    <button
                        type="button"
                        data-testid="desk-pull-list"
                        onClick={onPullList}
                        disabled={none}
                        className="flex h-10 items-center gap-2 rounded-xl border border-white/25 px-3 text-sm font-semibold hover:bg-white/10 disabled:opacity-40"
                    >
                        <ClipboardList className="h-4 w-4 max-[1400px]:hidden" />
                        {t("packing.bar.pull")}
                    </button>
                )}
                {onPack && (
                    <button
                        type="button"
                        data-testid="desk-pack"
                        onClick={onPack}
                        disabled={none}
                        className="flex h-10 items-center gap-2 rounded-xl border border-white/25 px-3 text-sm font-semibold hover:bg-white/10 disabled:opacity-40"
                    >
                        <PackageCheck className="h-4 w-4 max-[1400px]:hidden" />
                        {t("packing.bar.start")}
                    </button>
                )}
                {onShipPacked && packedCount > 0 && packedCount < selectedCount && !shipping && (
                    <button
                        type="button"
                        data-testid="desk-ship-packed"
                        onClick={onShipPacked}
                        className="flex h-10 items-center gap-2 rounded-xl bg-[#9BE1BC] px-4 text-sm font-semibold text-[var(--ink)]"
                    >
                        <Truck className="h-4 w-4" />
                        {t("packing.bar.shipPacked", { count: packedCount })}
                    </button>
                )}
                <button
                    type="button"
                    onClick={onPrint}
                    disabled={none}
                    title={t("printing.printDirect")}
                    className="flex h-10 items-center gap-2 rounded-xl border border-white/25 px-3 text-sm font-semibold hover:bg-white/10 disabled:opacity-40"
                >
                    <Printer className="h-4 w-4 max-[1400px]:hidden" />
                    {t("printing.print")}
                </button>
                <button
                    type="button"
                    data-guide="desk-print"
                    onClick={onShip}
                    disabled={none || shipping}
                    className="flex h-10 items-center gap-2 rounded-xl bg-white px-5 text-sm font-semibold text-[var(--ink)] disabled:opacity-60"
                >
                    {shipping ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Truck className="h-4 w-4" />}
                    {handing?.retry
                        ? t("printing.prime.retrying", handing.retry)
                        : handing
                        ? t("printing.prime.handing", { done: handing.done, total: handing.total })
                        : shipping
                          ? t("printing.shipping")
                          : t(primeLinked ? "printing.shipButtonLinked" : withPrime ? "printing.shipButton" : "printing.shipButtonPdf", { count: selectedCount })}
                </button>
            </div>
            {handing && (
                <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1 bg-white/10">
                    <span className="block h-full bg-[#9BE1BC] transition-[width] duration-500" style={{ width: `${Math.round((handing.done / handing.total) * 100)}%` }} />
                </span>
            )}
        </div>
    );
}
