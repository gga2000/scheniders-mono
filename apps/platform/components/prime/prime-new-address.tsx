"use client";

import { MapPinned } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { primeAnswerMap, type PrimeAddressAnswer } from "@/lib/prime/address-answer";
import { cn } from "@/lib/utils";

/** The address the customer wrote through their link, and their pin on the map when they dropped one. */
export function PrimeNewAddress({ answer, className }: { answer: PrimeAddressAnswer; className?: string }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const map = primeAnswerMap(answer);
    return (
        <div
            data-prime-new-address={answer.orderId}
            className={cn("flex items-start gap-2 rounded-xl bg-[#E3F2E9] px-3 py-2 text-[13px] text-[#165C39] dark:bg-emerald-400/10 dark:text-emerald-200", className)}
        >
            <MapPinned className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <p dir={dir} className="min-w-0 flex-1 text-left leading-snug">
                <b className="font-semibold">{t("prime.address.sent")}</b> <bdi className="text-foreground">{answer.address}</bdi>
                {map && (
                    <>
                        {" "}
                        <a href={map} target="_blank" rel="noopener noreferrer" className="whitespace-nowrap font-semibold underline underline-offset-2">
                            {t("prime.address.map")}
                        </a>
                    </>
                )}
            </p>
        </div>
    );
}
