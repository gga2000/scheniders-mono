import { OfferResultsPage } from "@/components/offers/results/offer-results-page";
import { PlanGate } from "@/components/plans/plan-gate";

/** What each offer and code brought. Comes with the plans that have offers. */
export default function Page() {
    return (
        <PlanGate feature="offers" className="p-6">
            <OfferResultsPage />
        </PlanGate>
    );
}
