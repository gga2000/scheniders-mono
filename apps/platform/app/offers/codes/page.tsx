import { Suspense } from "react";
import { OfferCodesPage } from "@/components/offers/codes/offer-codes-page";
import { PlanGate } from "@/components/plans/plan-gate";

/** Codes and ad links that open an offer. Comes with the plans that have offers. */
export default function Page() {
    return (
        <PlanGate feature="offers" className="p-6">
            <Suspense>
                <OfferCodesPage />
            </Suspense>
        </PlanGate>
    );
}
