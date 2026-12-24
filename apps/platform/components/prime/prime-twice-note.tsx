"use client";

import { Undo2 } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import type { PrimeShipmentView } from "@/lib/prime/chip-state";
import { primeFailedTwice } from "@/lib/prime/next-step";
import { primeProblemKind } from "@/lib/prime/problems";
import { formatCount } from "@/lib/utils";
import { PrimeNote } from "./prime-note";

/** «انعاد وما توصّل مرة ثانية» with Prime's fee so far, above everything else on a parcel whose second trip failed too (idea n5). */
export function PrimeTwiceNote({ order, view, readAt }: { order: { status: string }; view: PrimeShipmentView; readAt: number }) {
    const { t } = useLanguage();
    const kind = primeProblemKind(view, order.status, readAt);
    if (kind === null || !primeFailedTwice(view, kind)) return null;
    return (
        <div data-prime-twice-note className="px-6 pb-5 pt-5">
            <PrimeNote icon={Undo2} tone="red" title={t("prime.twice.title")}>
                {view.shipmentCharge === null ? t("prime.twice.body") : t("prime.twice.bodyFee", { fee: formatCount(view.shipmentCharge) })}
            </PrimeNote>
        </div>
    );
}
