import { PriceTestPage } from "@/components/offers/price-test-page";
import { PlanGate } from "@/components/plans/plan-gate";

/** Price tests are a Business tool (price.tests). */
export default function Page() {
    return (
        <PlanGate feature="price.tests" className="p-6">
            <PriceTestPage />
        </PlanGate>
    );
}
