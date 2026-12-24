import { OfferPartnersPage } from "@/components/offers/partners/offer-partners-page";
import { PlanGate } from "@/components/plans/plan-gate";

/** Creators and partners: their codes, commission and payments. Comes with the plans that have offers. */
export default function Page() {
    return (
        <PlanGate feature="offers" className="p-6">
            <OfferPartnersPage />
        </PlanGate>
    );
}
